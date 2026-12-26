import React, { useEffect, useRef, useState } from 'react';
import { Camera, GripVertical, Loader2, Lock, Mic, Send, X } from 'lucide-react';
import {
  createSpeechRecognizer,
  isDesktopElectron,
  startAudioRecording,
  transcribeAudioBlob,
  type RecordedAudioSession,
} from '../lib/speech';
import { getSpeechLocale, getTranslations, type AppLanguage } from '../lib/i18n';
import type { FloatingVoiceStatus } from '../types/vortex';

interface FloatingPanelProps {
  visible: boolean;
  language?: AppLanguage;
  initialX: number;
  initialY: number;
  hasVision: boolean;
  liveScreenActive: boolean;
  voiceStatus?: FloatingVoiceStatus;
  audioLevel?: number;
  statusNote?: string;
  groqApiKey?: string;
  geminiApiKey?: string;
  hasGeminiKey?: boolean;
  preferredSttProvider?: 'groq' | 'gemini';
  onMoveEnd: (x: number, y: number) => void;
  onClose: () => void;
  onCancelVoice?: () => void;
  onQuickVoiceSend: (text: string) => void;
  onToggleLiveScreen: () => Promise<void>;
}

export const FloatingPanel: React.FC<FloatingPanelProps> = ({
  visible,
  language = 'pt',
  initialX,
  initialY,
  hasVision,
  liveScreenActive,
  voiceStatus = 'idle',
  audioLevel = 0,
  statusNote = '',
  groqApiKey,
  geminiApiKey,
  hasGeminiKey,
  preferredSttProvider,
  onMoveEnd,
  onClose,
  onCancelVoice,
  onQuickVoiceSend,
  onToggleLiveScreen,
}) => {
  const t = getTranslations(language);
  const [pos, setPos] = useState({ x: initialX, y: initialY });
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [localLevel, setLocalLevel] = useState(0);
  const [liveText, setLiveText] = useState('');
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );
  const recRef = useRef<ReturnType<typeof createSpeechRecognizer>>(null);
  const mediaSessionRef = useRef<RecordedAudioSession | null>(null);
  const textRef = useRef('');
  const silenceRef = useRef<number | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const effectiveStatus: FloatingVoiceStatus = listening
    ? 'listening'
    : transcribing
      ? 'thinking'
      : voiceStatus;
  const effectiveLevel = listening ? localLevel : audioLevel;

  useEffect(() => {
    if (!visible || effectiveStatus === 'idle') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;
    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      const bars = 7;
      const gap = 3;
      const barW = 3;
      const startX = 2;
      const lvl = Math.max(0.12, Math.min(1, effectiveLevel || 0.28));
      const color =
        effectiveStatus === 'listening'
          ? '#EF4444'
          : effectiveStatus === 'thinking'
            ? '#60A5FA'
            : effectiveStatus === 'speaking'
              ? '#38BDF8'
              : '#F87171';
      ctx.fillStyle = color;
      phase += effectiveStatus === 'thinking' ? 0.14 : 0.22;
      for (let i = 0; i < bars; i++) {
        const wave = Math.abs(Math.sin(phase + i * 0.72));
        const mult = effectiveStatus === 'thinking' ? 0.45 : lvl;
        const h = Math.max(4, Math.min(20, 4 + wave * 16 * Math.max(0.28, mult)));
        const x = startX + i * (barW + gap);
        const y = (canvas.height - h) / 2;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(x, y, barW, h, 2);
        } else {
          ctx.rect(x, y, barW, h);
        }
        ctx.fill();
      }
      rafId = window.requestAnimationFrame(draw);
    };
    rafId = window.requestAnimationFrame(draw);
    return () => window.cancelAnimationFrame(rafId);
  }, [visible, effectiveStatus, effectiveLevel]);

  if (!visible) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const nextX = Math.max(8, Math.min(window.innerWidth - 310, dragRef.current.origX + dx));
    const nextY = Math.max(8, Math.min(window.innerHeight - 68, dragRef.current.origY + dy));
    setPos({ x: nextX, y: nextY });
  };

  const handlePointerUp = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    onMoveEnd(Math.round(pos.x), Math.round(pos.y));
  };

  const showTempNote = (msg: string, ms = 3200) => {
    setLiveText(msg);
    window.setTimeout(() => {
      setLiveText((prev) => (prev === msg ? '' : prev));
    }, ms);
  };

  const cancelLocalOrParentVoice = () => {
    if (silenceRef.current !== null) {
      window.clearTimeout(silenceRef.current);
      silenceRef.current = null;
    }
    if (mediaSessionRef.current) {
      const s = mediaSessionRef.current;
      mediaSessionRef.current = null;
      s.cancel();
    }
    if (recRef.current) {
      try {
        recRef.current.stop();
      } catch {
        // ignore
      }
      recRef.current = null;
    }
    textRef.current = '';
    setLocalLevel(0);
    setListening(false);
    setTranscribing(false);
    setLiveText('');
    onCancelVoice?.();
  };

  const stopAndSendMic = async () => {
    if (silenceRef.current !== null) {
      window.clearTimeout(silenceRef.current);
      silenceRef.current = null;
    }

    if (isDesktopElectron() && mediaSessionRef.current) {
      const session = mediaSessionRef.current;
      mediaSessionRef.current = null;
      setListening(false);
      setLocalLevel(0);
      setTranscribing(true);
      setLiveText(t.fpThinking);
      try {
        const recorded = await session.stop();
        if (!recorded || recorded.blob.size < 300) {
          showTempNote(t.recTooShort);
          return;
        }
        const res = await transcribeAudioBlob({
          blob: recorded.blob,
          mimeType: recorded.mimeType,
          groqApiKey,
          geminiApiKey,
          preferredProvider: preferredSttProvider,
          language: 'auto',
        });
        if (!res.ok || !res.text?.trim()) {
          showTempNote(res.error || 'Falha ao transcrever.', 4200);
          return;
        }
        setLiveText('');
        onQuickVoiceSend(res.text.trim());
      } finally {
        setTranscribing(false);
      }
      return;
    }

    recRef.current?.stop();
    setListening(false);
    setLocalLevel(0);
    const sent = textRef.current.trim();
    textRef.current = '';
    setLiveText('');
    if (sent) onQuickVoiceSend(sent);
  };

  const toggleMic = () => {
    if (transcribing) return;
    if (effectiveStatus === 'listening' && listening) {
      void stopAndSendMic();
      return;
    }
    if (effectiveStatus === 'speaking' || effectiveStatus === 'thinking') {
      cancelLocalOrParentVoice();
      return;
    }

    if (isDesktopElectron()) {
      if (!groqApiKey && !geminiApiKey && !hasGeminiKey) {
        showTempNote('Adicione chave Groq ou AI Studio em Configurações.', 4500);
        return;
      }
      void (async () => {
        const session = await startAudioRecording({
          onAudioLevel: (lvl) => setLocalLevel(lvl),
          onError: (msg) => showTempNote(msg, 4200),
        });
        if (!session) return;
        mediaSessionRef.current = session;
        setListening(true);
        setLiveText(t.fpListening);
      })();
      return;
    }

    const rec = createSpeechRecognizer({
      continuous: true,
      language: getSpeechLocale(language),
      onTranscript: (txt) => {
        textRef.current = txt;
        setLiveText(txt);
        setLocalLevel(Math.min(1, 0.3 + (txt.length % 5) * 0.14));
        if (txt.length > 0) {
          if (silenceRef.current !== null) window.clearTimeout(silenceRef.current);
          silenceRef.current = window.setTimeout(() => {
            void stopAndSendMic();
          }, 1300);
        }
      },
      onEnd: () => {
        setListening(false);
        setLocalLevel(0);
      },
    });
    if (!rec) return;
    recRef.current = rec;
    textRef.current = '';
    setLiveText('');
    setLocalLevel(0.28);
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
      setLocalLevel(0);
    }
  };

  const statusLabel =
    effectiveStatus === 'listening'
      ? statusNote || t.fpListening
      : effectiveStatus === 'thinking'
        ? statusNote || t.fpThinking
        : effectiveStatus === 'speaking'
          ? statusNote || t.fpSpeaking
          : effectiveStatus === 'error'
            ? statusNote || 'Erro'
            : '';

  return (
    <div
      className="fixed z-40 flex flex-col items-center gap-1.5"
      style={{ transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`, left: 0, top: 0 }}
    >
      <div className="flex items-center gap-1.5 rounded-full border border-[#343844] bg-[#16171A]/95 px-2 py-1.5 shadow-2xl backdrop-blur-md">
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="flex cursor-grab items-center gap-1 px-0.5 text-[#7E8794] active:cursor-grabbing"
          title={t.fpDrag}
        >
          <GripVertical className="h-4 w-4" />
        </div>

        <button
          type="button"
          onClick={toggleMic}
          disabled={transcribing}
          title={
            effectiveStatus === 'thinking'
              ? t.fpThinking
              : effectiveStatus === 'listening'
                ? t.recSend
                : t.micTooltip
          }
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-70 ${
            effectiveStatus === 'listening'
              ? 'bg-[#E53935] text-white shadow-[0_0_14px_rgba(229,57,53,0.55)]'
              : effectiveStatus === 'thinking'
                ? 'bg-[#2563EB] text-white'
                : effectiveStatus === 'speaking'
                  ? 'bg-[#0EA5E9] text-white shadow-[0_0_14px_rgba(14,165,233,0.55)]'
                  : 'bg-[#22252C] text-[#E4E7EC] hover:bg-[#2C3039]'
          }`}
        >
          {effectiveStatus === 'thinking' ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : effectiveStatus === 'listening' ? (
            <Send className="h-4 w-4" />
          ) : (
            <Mic className="h-4 w-4" />
          )}
        </button>

        {effectiveStatus !== 'idle' && (
          <div className="flex min-w-[100px] items-center gap-1.5 px-1">
            <canvas ref={canvasRef} width={42} height={22} className="block shrink-0" />
            <span className="max-w-[68px] truncate text-[11px] font-semibold text-[#E4E7EC]">
              {statusLabel}
            </span>
          </div>
        )}

        <button
          type="button"
          onClick={() => void onToggleLiveScreen()}
          disabled={!hasVision}
          title={
            !hasVision
              ? t.fpNoVision
              : liveScreenActive
                ? t.fpScreenOn
                : t.fpScreenOff
          }
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
            !hasVision
              ? 'cursor-not-allowed bg-[#191B20] text-[#555D6A]'
              : liveScreenActive
                ? 'bg-[#16A34A] text-white shadow-[0_0_16px_rgba(22,163,74,0.65)] hover:bg-[#15803D]'
                : 'bg-[#22252C] text-[#E4E7EC] hover:bg-[#2C3039]'
          }`}
        >
          {!hasVision ? <Lock className="h-4 w-4" /> : <Camera className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={() => {
            if (effectiveStatus !== 'idle') {
              cancelLocalOrParentVoice();
            } else {
              onClose();
            }
          }}
          title={effectiveStatus !== 'idle' ? t.fpCancel : t.fpClose}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#7E8794] transition-colors hover:bg-[#23262E] hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {liveScreenActive && hasVision && (
        <div className="rounded-lg border border-[#16A34A]/50 bg-[#052E16]/95 px-2.5 py-0.5 text-[11px] font-medium text-[#86EFAC]">
          {t.fpLiveActive}
        </div>
      )}

      {liveText && effectiveStatus === 'idle' && (
        <div className="max-w-[260px] truncate rounded-lg border border-[#2C3038] bg-[#16171A]/95 px-2.5 py-1 text-xs text-[#DCE0E8] shadow-lg">
          {liveText}
        </div>
      )}
    </div>
  );
};
