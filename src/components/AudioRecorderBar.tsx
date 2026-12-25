import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Send, X } from 'lucide-react';
import { startAudioRecording, transcribeAudioBlob, type RecordedAudioSession } from '../lib/speech';
import { getTranslations, type AppLanguage } from '../lib/i18n';

const BAR_COUNT = 28;

interface AudioRecorderBarProps {
  language?: AppLanguage;
  groqApiKey?: string;
  geminiApiKey?: string;
  preferredProvider?: 'groq' | 'gemini';
  onTranscribed: (text: string, provider?: string) => void;
  onCancel: () => void;
  onError?: (msg: string) => void;
}

function formatDuration(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const AudioRecorderBar: React.FC<AudioRecorderBarProps> = ({
  language = 'pt',
  groqApiKey,
  geminiApiKey,
  preferredProvider,
  onTranscribed,
  onCancel,
  onError,
}) => {
  const t = getTranslations(language);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [status, setStatus] = useState<'starting' | 'recording' | 'transcribing'>('starting');
  const [bars, setBars] = useState<number[]>(() => Array(BAR_COUNT).fill(0.14));
  const [localError, setLocalError] = useState('');

  const sessionRef = useRef<RecordedAudioSession | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const submittingRef = useRef(false);
  const smoothedRef = useRef<number[]>(Array(BAR_COUNT).fill(0.14));
  const onCancelRef = useRef(onCancel);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onCancelRef.current = onCancel;
  }, [onCancel]);
  useEffect(() => {
    onErrorRef.current = onError;
  }, [onError]);

  const stopAudioMeter = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const cleanupAll = useCallback(() => {
    stopAudioMeter();
    if (sessionRef.current) {
      sessionRef.current.cancel();
      sessionRef.current = null;
    }
  }, [stopAudioMeter]);

  useEffect(() => {
    mountedRef.current = true;
    let cancelled = false;

    const boot = async () => {
      const session = await startAudioRecording({
        onError: (msg) => {
          if (!cancelled && mountedRef.current) {
            setLocalError(msg);
            onErrorRef.current?.(msg);
          }
        },
      });
      if (!session) {
        if (!cancelled && mountedRef.current) {
          onCancelRef.current();
        }
        return;
      }
      if (cancelled || !mountedRef.current) {
        session.cancel();
        return;
      }

      sessionRef.current = session;
      setStatus('recording');
      setElapsedSec(0);

      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        if (!mountedRef.current) return;
        setElapsedSec(Math.floor((Date.now() - startedAt) / 1000));
      }, 250);

      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          ctx.resume().catch(() => {});
          const source = ctx.createMediaStreamSource(session.stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 128;
          analyser.smoothingTimeConstant = 0.65;
          source.connect(analyser);

          const freqData = new Uint8Array(analyser.frequencyBinCount);
          const half = Math.floor(BAR_COUNT / 2);

          const renderWave = () => {
            if (cancelled || !mountedRef.current) return;
            analyser.getByteFrequencyData(freqData);

            // Compute overall voice energy + symmetric per-bin levels so bars feel organic
            let total = 0;
            for (let i = 0; i < freqData.length; i++) total += freqData[i];
            const overall = Math.min(1, total / (freqData.length * 110));

            const next: number[] = Array(BAR_COUNT).fill(0.14);
            for (let i = 0; i < half; i++) {
              const binIdx = Math.min(freqData.length - 1, Math.floor((i / half) * (freqData.length * 0.72)));
              const binEnergy = freqData[binIdx] / 255;
              const centerWeight = 1 - (i / half) * 0.35;
              const target = Math.max(0.12, Math.min(1, (binEnergy * 0.78 + overall * 0.52) * centerWeight * 1.4));

              const leftIdx = half - 1 - i;
              const rightIdx = half + i;
              const prevL = smoothedRef.current[leftIdx];
              const prevR = smoothedRef.current[rightIdx];
              const valL = prevL * 0.45 + target * 0.55;
              const valR = prevR * 0.45 + (target * (0.94 + (i % 3) * 0.03)) * 0.55;
              smoothedRef.current[leftIdx] = valL;
              smoothedRef.current[rightIdx] = valR;
              next[leftIdx] = valL;
              next[rightIdx] = Math.min(1, valR);
            }
            setBars(next);
            rafRef.current = requestAnimationFrame(renderWave);
          };

          rafRef.current = requestAnimationFrame(renderWave);
        }
      } catch {
        // Fallback: keep idle bars while recording still works
      }
    };

    void boot();

    return () => {
      cancelled = true;
      mountedRef.current = false;
      cleanupAll();
    };
  }, [cleanupAll]);

  const handleCancel = useCallback(() => {
    if (submittingRef.current) return;
    cleanupAll();
    onCancel();
  }, [cleanupAll, onCancel]);

  const handleSend = useCallback(async () => {
    if (submittingRef.current || status !== 'recording') return;
    const session = sessionRef.current;
    if (!session) return;

    submittingRef.current = true;
    sessionRef.current = null;
    stopAudioMeter();
    setLocalError('');
    setStatus('transcribing');

    try {
      const recorded = await session.stop();
      if (!recorded || recorded.blob.size < 300) {
        onError?.(t.recTooShort);
        onCancel();
        return;
      }

      const res = await transcribeAudioBlob({
        blob: recorded.blob,
        mimeType: recorded.mimeType,
        groqApiKey,
        geminiApiKey,
        preferredProvider,
        language: 'auto',
      });

      if (!mountedRef.current) return;
      if (!res.ok || !res.text?.trim()) {
        onError?.(res.error || t.recFailed);
        onCancel();
        return;
      }

      onTranscribed(res.text.trim(), res.provider);
    } finally {
      submittingRef.current = false;
    }
  }, [geminiApiKey, groqApiKey, onCancel, onError, onTranscribed, preferredProvider, status, stopAudioMeter, t.recFailed, t.recTooShort]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleCancel();
      } else if (e.key === 'Enter' && !e.shiftKey && status === 'recording') {
        e.preventDefault();
        void handleSend();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCancel, handleSend, status]);

  return (
    <div
      className="flex flex-col gap-2 rounded-2xl border border-[#E53935]/45 bg-[#16171A] px-3.5 py-3 shadow-[0_0_24px_rgba(229,57,53,0.12)]"
      role="region"
      aria-label={t.recAria}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 sm:flex-nowrap">
        {/* Left: Status dot + timer */}
        <div className="flex shrink-0 items-center gap-2.5">
          {status === 'transcribing' ? (
            <Loader2 className="h-4 w-4 animate-spin text-[#E53935]" />
          ) : (
            <span className="relative flex h-2.5 w-2.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[#E53935] opacity-75" />
              <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#E53935]" />
            </span>
          )}
          <div className="flex items-baseline gap-2">
            <span className="text-xs font-medium text-[#F2F3F5]">
              {status === 'starting'
                ? t.recOpening
                : status === 'transcribing'
                  ? t.recTranscribing
                  : t.recRecording}
            </span>
            <span className="font-mono text-xs font-semibold tabular-nums text-[#FCA5A5]">
              {formatDuration(elapsedSec)}
            </span>
          </div>
        </div>

        {/* Center: Live Web Audio AnalyserNode waveform */}
        <div
          className="flex h-9 min-w-[120px] flex-1 items-center justify-center gap-[3px] overflow-hidden rounded-xl bg-[#0F1012] px-3"
          aria-hidden="true"
        >
          {bars.map((lvl, idx) => {
            const pct = status === 'transcribing' ? 0.24 : Math.max(0.14, Math.min(1, lvl));
            return (
              <span
                key={idx}
                className={`w-[3px] rounded-full transition-transform duration-75 ${
                  status === 'transcribing'
                    ? 'animate-pulse bg-[#7E8794]'
                    : lvl > 0.45
                      ? 'bg-[#E53935]'
                      : 'bg-[#F2F3F5]/75'
                }`}
                style={{
                  height: '28px',
                  transform: `scaleY(${pct.toFixed(2)})`,
                  opacity: status === 'transcribing' ? 0.55 : Math.max(0.32, Math.min(1, lvl + 0.28)),
                }}
              />
            );
          })}
        </div>

        {/* Right: Cancelar & Enviar */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={handleCancel}
            disabled={status === 'transcribing'}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#2D313B] bg-[#1C1E24] px-3 text-xs font-medium text-[#D0D5DD] transition-colors hover:border-[#3E4351] hover:bg-[#252830] hover:text-white disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" />
            <span>{t.cancel}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleSend()}
            disabled={status !== 'recording'}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#E53935] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#DC2626] disabled:opacity-50"
          >
            {status === 'transcribing' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            <span>{t.recSend}</span>
          </button>
        </div>
      </div>

      {localError && <p className="px-1 text-xs text-[#FCA5A5]">{localError}</p>}
    </div>
  );
};
