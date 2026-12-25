import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Mic, MicOff, PhoneOff, Volume2, VolumeX } from 'lucide-react';
import {
  createSpeechRecognizer,
  isDesktopElectron,
  startAudioRecording,
  stopSpeaking,
  transcribeAudioBlob,
  unlockAudioOutput,
  type RecordedAudioSession,
} from '../lib/speech';
import type { VoiceProviderId } from '../types/vortex';

interface VoiceCallModalProps {
  open: boolean;
  onClose: () => void;
  voiceProvider: VoiceProviderId;
  voiceName: string;
  modelName: string;
  isAiSpeaking: boolean;
  aiAudioLevel: number;
  isThinking: boolean;
  liveStatus?: string;
  lastAiReply?: string;
  liveScreenActive: boolean;
  groqApiKey?: string;
  geminiApiKey?: string;
  hasGeminiKey?: boolean;
  preferredSttProvider?: 'groq' | 'gemini';
  onSendVoiceMessage: (transcript: string) => Promise<void>;
  onStopAiAudio: () => void;
}

export const VoiceCallModal: React.FC<VoiceCallModalProps> = ({
  open,
  onClose,
  voiceProvider,
  voiceName,
  modelName,
  isAiSpeaking,
  aiAudioLevel,
  isThinking,
  liveStatus,
  lastAiReply,
  liveScreenActive,
  groqApiKey,
  geminiApiKey,
  hasGeminiKey,
  preferredSttProvider,
  onSendVoiceMessage,
  onStopAiAudio,
}) => {
  const [micMuted, setMicMuted] = useState(false);
  const [aiMuted, setAiMuted] = useState(false);
  const [isUserSpeaking, setIsUserSpeaking] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [lastError, setLastError] = useState('');

  // Stable refs so parent re-renders (e.g. aiAudioLevel at 60fps) NEVER tear down mic or speech recognizer!
  const onCloseRef = useRef(onClose);
  const onSendVoiceMessageRef = useRef(onSendVoiceMessage);
  const onStopAiAudioRef = useRef(onStopAiAudio);
  const groqKeyRef = useRef(groqApiKey || '');
  const geminiKeyRef = useRef(geminiApiKey || '');
  const hasGeminiKeyRef = useRef(Boolean(hasGeminiKey));
  const preferredSttRef = useRef(preferredSttProvider);
  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    onSendVoiceMessageRef.current = onSendVoiceMessage;
  }, [onSendVoiceMessage]);
  useEffect(() => {
    onStopAiAudioRef.current = onStopAiAudio;
  }, [onStopAiAudio]);
  useEffect(() => {
    groqKeyRef.current = groqApiKey || '';
    geminiKeyRef.current = geminiApiKey || '';
    hasGeminiKeyRef.current = Boolean(hasGeminiKey);
    preferredSttRef.current = preferredSttProvider;
  }, [geminiApiKey, groqApiKey, hasGeminiKey, preferredSttProvider]);

  const recognizerRef = useRef<ReturnType<typeof createSpeechRecognizer>>(null);
  const mediaSessionRef = useRef<RecordedAudioSession | null>(null);
  const speechDetectedRef = useRef(false);
  const lastVoiceMsRef = useRef(0);
  const silenceTimerRef = useRef<number | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const transcriptRef = useRef('');
  const inFlightRef = useRef(false);
  const busyRef = useRef(false);
  const micMutedRef = useRef(false);
  const openRef = useRef(false);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  useEffect(() => {
    busyRef.current = isThinking || isAiSpeaking || inFlightRef.current;
  }, [isThinking, isAiSpeaking]);

  const clearTimers = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const stopMicAnalyser = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const stopRecognition = useCallback(() => {
    clearTimers();
    if (mediaSessionRef.current) {
      const session = mediaSessionRef.current;
      mediaSessionRef.current = null;
      session.cancel();
    }
    speechDetectedRef.current = false;
    if (recognizerRef.current) {
      const rec = recognizerRef.current;
      recognizerRef.current = null;
      rec.onend = null;
      rec.onresult = null;
      rec.onerror = null;
      try {
        rec.abort();
      } catch {
        // ignore
      }
    }
    setIsUserSpeaking(false);
  }, [clearTimers]);

  const startSmartListeningRef = useRef<() => void>(() => {});

  const flushAndSend = useCallback(async () => {
    if (silenceTimerRef.current !== null) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }

    if (isDesktopElectron()) {
      const session = mediaSessionRef.current;
      if (!session || inFlightRef.current || !openRef.current) return;
      mediaSessionRef.current = null;
      speechDetectedRef.current = false;
      setIsUserSpeaking(false);
      setIsTranscribing(true);
      inFlightRef.current = true;
      busyRef.current = true;
      setLastError('');
      try {
        const recorded = await session.stop();
        if (!recorded || recorded.blob.size < 500 || !openRef.current) {
          return;
        }
        const stt = await transcribeAudioBlob({
          blob: recorded.blob,
          mimeType: recorded.mimeType,
          groqApiKey: groqKeyRef.current,
          geminiApiKey: geminiKeyRef.current,
          preferredProvider: preferredSttRef.current,
          language: 'pt-BR',
        });
        if (!openRef.current) return;
        if (!stt.ok) {
          setLastError(stt.error || 'Erro ao transcrever fala.');
          return;
        }
        const text = (stt.text || '').trim();
        if (!text) return;
        setLiveTranscript(text);
        await onSendVoiceMessageRef.current(text);
        setLiveTranscript('');
      } catch (err) {
        setLastError(err instanceof Error ? err.message : 'Erro ao enviar fala.');
      } finally {
        setIsTranscribing(false);
        inFlightRef.current = false;
        busyRef.current = false;
        if (openRef.current && !micMutedRef.current) {
          if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
          restartTimerRef.current = window.setTimeout(() => {
            if (openRef.current && !micMutedRef.current && !busyRef.current) {
              startSmartListeningRef.current();
            }
          }, 220);
        }
      }
      return;
    }

    const text = transcriptRef.current.trim();
    transcriptRef.current = '';
    setLiveTranscript('');
    setIsUserSpeaking(false);
    if (!text || inFlightRef.current || !openRef.current) return;

    inFlightRef.current = true;
    busyRef.current = true;
    setLastError('');
    stopRecognition();

    try {
      await onSendVoiceMessageRef.current(text);
    } catch (err) {
      setLastError(err instanceof Error ? err.message : 'Erro ao enviar fala.');
    } finally {
      inFlightRef.current = false;
      busyRef.current = false;
      if (openRef.current && !micMutedRef.current) {
        if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
        restartTimerRef.current = window.setTimeout(() => {
          if (openRef.current && !micMutedRef.current && !busyRef.current) {
            startSmartListeningRef.current();
          }
        }, 200);
      }
    }
  }, [stopRecognition]);

  const flushAndSendRef = useRef(flushAndSend);
  useEffect(() => {
    flushAndSendRef.current = flushAndSend;
  }, [flushAndSend]);

  const startSmartListening = useCallback(() => {
    if (
      !openRef.current ||
      micMutedRef.current ||
      busyRef.current ||
      inFlightRef.current ||
      recognizerRef.current ||
      mediaSessionRef.current
    ) {
      return;
    }

    if (isDesktopElectron()) {
      if (!groqKeyRef.current && !geminiKeyRef.current && !hasGeminiKeyRef.current) {
        setLastError(
          'Adicione uma chave Groq ou Google AI Studio em Configurações para transcrever sua voz no desktop.'
        );
        return;
      }
      speechDetectedRef.current = false;
      void (async () => {
        const session = await startAudioRecording({
          onError: (msg) => setLastError(msg),
        });
        if (!session) return;
        if (!openRef.current || micMutedRef.current || busyRef.current || inFlightRef.current) {
          session.cancel();
          return;
        }
        mediaSessionRef.current = session;
      })();
      return;
    }

    const rec = createSpeechRecognizer({
      continuous: true,
      onTranscript: (text, isFinal) => {
        if (!openRef.current || micMutedRef.current || inFlightRef.current) return;
        transcriptRef.current = text;
        setLiveTranscript(text);
        if (text.length > 0) {
          setIsUserSpeaking(true);
          if (silenceTimerRef.current !== null) {
            window.clearTimeout(silenceTimerRef.current);
          }
          // Ultra-fast end-of-speech auto-send:
          // 350ms when browser marks phrase final, 680ms on natural pause
          const delayMs = isFinal ? 350 : 680;
          silenceTimerRef.current = window.setTimeout(() => {
            void flushAndSend();
          }, delayMs);
        }
      },
      onError: (msg) => {
        setLastError(msg);
      },
      onEnd: () => {
        recognizerRef.current = null;
        // If user already spoke something when recognition auto-stopped, send it immediately!
        if (transcriptRef.current.trim() && !inFlightRef.current && openRef.current) {
          void flushAndSend();
          return;
        }
        if (openRef.current && !micMutedRef.current && !busyRef.current && !inFlightRef.current) {
          if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
          restartTimerRef.current = window.setTimeout(() => startSmartListeningRef.current(), 180);
        }
      },
    });

    if (!rec) {
      setLastError('Reconhecimento de voz não suportado. Use Chrome, Edge ou Opera GX.');
      return;
    }

    recognizerRef.current = rec;
    try {
      rec.start();
    } catch {
      recognizerRef.current = null;
    }
  }, [flushAndSend]);

  useEffect(() => {
    startSmartListeningRef.current = startSmartListening;
  }, [startSmartListening]);

  // Lifecycle tied STRICTLY to [open] — never torn down by audio level or message renders!
  useEffect(() => {
    if (!open) {
      openRef.current = false;
      inFlightRef.current = false;
      busyRef.current = false;
      transcriptRef.current = '';
      stopSpeaking();
      stopRecognition();
      stopMicAnalyser();
      setLiveTranscript('');
      setLastError('');
      setMicMuted(false);
      setAiMuted(false);
      return;
    }

    openRef.current = true;
    unlockAudioOutput();

    let cancelled = false;
    (async () => {
      try {
        if (navigator.mediaDevices?.getUserMedia) {
          const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (cancelled || !openRef.current) {
            stream.getTracks().forEach((t) => t.stop());
            return;
          }
          streamRef.current = stream;
          const AudioCtx =
            window.AudioContext ||
            (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          ctx.resume().catch(() => {});
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          analyser.smoothingTimeConstant = 0.6;
          source.connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);

          const loop = () => {
            if (cancelled || !openRef.current) return;
            if (!micMutedRef.current && !busyRef.current) {
              analyser.getByteFrequencyData(data);
              let sum = 0;
              for (let i = 0; i < data.length; i++) sum += data[i];
              const rms = Math.min(1, sum / data.length / 88);
              setMicLevel(rms);

              if (isDesktopElectron() && mediaSessionRef.current && !inFlightRef.current) {
                const now = performance.now();
                if (rms > 0.14) {
                  lastVoiceMsRef.current = now;
                  if (!speechDetectedRef.current) {
                    speechDetectedRef.current = true;
                    setIsUserSpeaking(true);
                  }
                } else if (speechDetectedRef.current && now - lastVoiceMsRef.current > 950) {
                  speechDetectedRef.current = false;
                  void flushAndSendRef.current();
                }
              }
            } else {
              setMicLevel(0);
            }
            rafRef.current = requestAnimationFrame(loop);
          };
          rafRef.current = requestAnimationFrame(loop);
        }
      } catch {
        setLastError('Permita o acesso ao microfone para que a esfera reaja à sua voz.');
      }
    })();

    startSmartListeningRef.current();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);

    return () => {
      cancelled = true;
      openRef.current = false;
      window.removeEventListener('keydown', onKey);
      stopRecognition();
      stopMicAnalyser();
    };
  }, [open, stopMicAnalyser, stopRecognition]);

  // Pause smart mic while AI is thinking/speaking, resume immediately after
  useEffect(() => {
    if (!open) return;
    if (isThinking || isAiSpeaking || micMuted) {
      stopRecognition();
    } else if (!inFlightRef.current) {
      if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = window.setTimeout(() => {
        if (openRef.current && !micMutedRef.current && !busyRef.current && !inFlightRef.current) {
          startSmartListeningRef.current();
        }
      }, 180);
      return () => {
        if (restartTimerRef.current !== null) {
          window.clearTimeout(restartTimerRef.current);
          restartTimerRef.current = null;
        }
      };
    }
  }, [isAiSpeaking, isThinking, micMuted, open, stopRecognition]);

  // Stop AI voice when user hits "Mutar IA"
  useEffect(() => {
    if (!open) return;
    if (aiMuted) {
      stopSpeaking();
      onStopAiAudioRef.current();
    }
  }, [aiMuted, open]);

  if (!open) return null;

  const activeEnergy = isAiSpeaking ? aiAudioLevel : isUserSpeaking || micLevel > 0.06 ? micLevel : 0;
  const orbScale = 1 + activeEnergy * 0.34;
  const auraScale = 1.05 + activeEnergy * 0.58;
  const glowOpacity = 0.25 + activeEnergy * 0.55;

  const statusText = micMuted
    ? 'Microfone mutado'
    : isTranscribing
      ? 'Transcrevendo fala...'
      : isThinking
        ? liveStatus || 'Pensando rápido...'
        : isAiSpeaking
          ? aiMuted
            ? 'IA respondendo (áudio mutado)'
            : 'Vortex Code falando...'
          : isUserSpeaking
            ? 'Ouvindo o senhor... envia assim que pausar'
            : 'Pronto — pode falar, senhor';

  const voiceLabel =
    voiceProvider === 'browser'
      ? 'Voz do navegador'
      : `${
          voiceProvider === 'gemini_voice'
            ? 'Gemini Vozes'
            : voiceProvider === 'cartesia'
              ? 'Cartesia'
              : 'ElevenLabs'
        }${voiceName ? ` · ${voiceName}` : ''}`;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-between bg-[#09090B] px-6 py-8 text-[#F2F3F5]"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex w-full max-w-3xl items-center justify-between">
        <div>
          <h2 className="font-display text-lg font-semibold tracking-tight text-white">
            Ligação inteligente — Vortex Code
          </h2>
          <p className="mt-0.5 text-xs text-[#8C94A0]">
            {modelName} · {voiceLabel}
            {liveScreenActive ? ' · Vendo tela ao vivo' : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onCloseRef.current()}
          className="rounded-lg border border-[#2A2D35] bg-[#16171A] px-3.5 py-2 text-xs font-medium text-[#D0D5DD] transition-colors hover:bg-[#22252C] hover:text-white whitespace-nowrap shrink-0"
        >
          Voltar ao chat
        </button>
      </div>

      {/* Giant Voice-Reactive Red Sphere */}
      <div className="flex flex-1 flex-col items-center justify-center px-4">
        <div className="relative flex items-center justify-center">
          <div
            className="pointer-events-none absolute h-[230px] w-[230px] rounded-full border border-[#E53935]/50 transition-transform duration-75 sm:h-[290px] sm:w-[290px]"
            style={{
              transform: `scale(${auraScale.toFixed(3)})`,
              opacity: Math.min(0.8, 0.15 + activeEnergy * 0.8),
            }}
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute h-[250px] w-[250px] rounded-full bg-[#E53935] blur-3xl transition-transform duration-75 sm:h-[310px] sm:w-[310px]"
            style={{
              transform: `scale(${(0.92 + activeEnergy * 0.42).toFixed(3)})`,
              opacity: glowOpacity,
            }}
            aria-hidden="true"
          />

          <button
            type="button"
            onClick={() => {
              unlockAudioOutput();
              if (isAiSpeaking) {
                stopSpeaking();
                onStopAiAudioRef.current();
              } else if (transcriptRef.current.trim() || (isDesktopElectron() && speechDetectedRef.current)) {
                void flushAndSend();
              }
            }}
            aria-label="Esfera de voz reativa"
            className="relative flex h-[220px] w-[220px] select-none items-center justify-center overflow-hidden rounded-full shadow-[0_0_95px_rgba(229,57,53,0.48)] transition-transform duration-75 sm:h-[275px] sm:w-[275px]"
            style={{
              transform: `scale(${orbScale.toFixed(3)})`,
              background:
                'radial-gradient(circle at 34% 30%, #FF8A80 0%, #EF4444 25%, #B91C1C 62%, #450A0A 100%)',
            }}
          >
            <div
              className="orb-sheen-spin pointer-events-none absolute inset-0 rounded-full opacity-35"
              style={{
                background:
                  'conic-gradient(from 0deg, transparent 0deg, rgba(255,255,255,0.42) 45deg, transparent 105deg, transparent 215deg, rgba(255,138,128,0.4) 265deg, transparent 320deg)',
              }}
              aria-hidden="true"
            />
            <span className="relative z-10 flex flex-col items-center gap-2">
              {micMuted ? (
                <MicOff className="h-9 w-9 text-white/90" />
              ) : (
                <Mic className="h-9 w-9 text-white drop-shadow" />
              )}
              <span className="text-xs font-medium text-white/90">
                {isAiSpeaking
                  ? 'Toque p/ interromper'
                  : isUserSpeaking
                    ? 'Toque p/ enviar agora'
                    : isThinking
                      ? 'Aguarde...'
                      : 'Escutando'}
              </span>
            </span>
          </button>
        </div>

        {/* Waveform bars reflecting live voice tone */}
        <div className="mt-9 flex h-8 items-center justify-center gap-1.5" aria-hidden="true">
          {[0.55, 0.85, 1.0, 0.72, 0.95, 0.65, 0.88, 0.58, 0.76].map((factor, idx) => (
            <span
              key={idx}
              className="w-1.5 rounded-full bg-[#E53935] transition-transform duration-75"
              style={{
                height: '28px',
                transform: `scaleY(${Math.max(0.18, Math.min(1, activeEnergy * factor * 1.45)).toFixed(2)})`,
                opacity: activeEnergy > 0.04 ? 0.95 : 0.35,
              }}
            />
          ))}
        </div>

        <p className="mt-4 text-sm font-medium text-[#DCE0E8]">{statusText}</p>
        {liveTranscript && (
          <p className="mt-2 max-w-lg text-center text-sm text-[#A4ACB8]">“{liveTranscript}”</p>
        )}
        {!liveTranscript && lastAiReply && (isThinking || isAiSpeaking) && (
          <p className="mt-2 max-w-xl text-center text-sm leading-relaxed text-[#C8CDD6]">
            {lastAiReply.replace(/```[\s\S]*?```/g, '[código no chat]').slice(0, 260)}
          </p>
        )}
        {lastError && (
          <p className="mt-3 max-w-md text-center text-xs text-[#FCA5A5]">{lastError}</p>
        )}
      </div>

      {/* Call Controls */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={() => {
            unlockAudioOutput();
            setMicMuted((v) => !v);
          }}
          className={`flex items-center gap-2 rounded-full border px-5 py-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
            micMuted
              ? 'border-[#E53935]/60 bg-[#E53935]/20 text-[#FCA5A5]'
              : 'border-[#2E323A] bg-[#16171A] text-[#E4E7EC] hover:bg-[#22252C]'
          }`}
        >
          {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          <span>{micMuted ? 'Microfone mutado' : 'Mutar microfone'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            const next = !aiMuted;
            setAiMuted(next);
            window.dispatchEvent(new CustomEvent('vortex-ai-mute', { detail: next }));
          }}
          className={`flex items-center gap-2 rounded-full border px-5 py-3 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
            aiMuted
              ? 'border-[#E53935]/60 bg-[#E53935]/20 text-[#FCA5A5]'
              : 'border-[#2E323A] bg-[#16171A] text-[#E4E7EC] hover:bg-[#22252C]'
          }`}
        >
          {aiMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          <span>{aiMuted ? 'IA mutada' : 'Mutar IA'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            stopSpeaking();
            onCloseRef.current();
          }}
          className="flex items-center gap-2 rounded-full bg-[#DC2626] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#B91C1C] whitespace-nowrap shrink-0"
        >
          <PhoneOff className="h-4 w-4" />
          <span>Encerrar ligação</span>
        </button>
      </div>
    </div>
  );
};
