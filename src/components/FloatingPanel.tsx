import React, { useRef, useState } from 'react';
import { Camera, GripVertical, Loader2, Lock, Mic, Send, X } from 'lucide-react';
import {
  createSpeechRecognizer,
  isDesktopElectron,
  startAudioRecording,
  transcribeAudioBlob,
  type RecordedAudioSession,
} from '../lib/speech';
import { DEFAULT_SPHERE_COLOR } from '../lib/sphereColors';
import { getSpeechLocale, getTranslations, type AppLanguage } from '../lib/i18n';
import type { FloatingVoiceStatus } from '../types/vortex';
import { VortexCallSphere, type SphereBehaviorMode } from './VortexCallSphere';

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
  sphereColor?: string;
  continuousListening?: boolean;
  micActive?: boolean;
  reconnecting?: boolean;
  warningText?: string;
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
  sphereColor = DEFAULT_SPHERE_COLOR,
  continuousListening = false,
  micActive = false,
  reconnecting = false,
  warningText = '',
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

  const effectiveStatus: FloatingVoiceStatus = listening
    ? 'listening'
    : transcribing
      ? 'thinking'
      : voiceStatus;
  const effectiveLevel = listening ? localLevel : audioLevel;
  const isMicOn = Boolean(micActive || listening || effectiveStatus === 'listening' || continuousListening);

  if (!visible) return null;

  const sphereMode: SphereBehaviorMode =
    effectiveStatus === 'listening'
      ? 'listening'
      : effectiveStatus === 'thinking'
        ? 'thinking'
        : effectiveStatus === 'speaking'
          ? 'speaking'
          : effectiveStatus === 'error'
            ? 'error'
            : 'idle';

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
    const nextX = Math.max(8, Math.min(window.innerWidth - 330, dragRef.current.origX + dx));
    const nextY = Math.max(8, Math.min(window.innerHeight - 76, dragRef.current.origY + dy));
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
          onTrackEnded: () => {
            mediaSessionRef.current = null;
            setListening(false);
            setLocalLevel(0);
            showTempNote('Microfone desconectado', 3600);
          },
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
          : effectiveStatus === 'reconnecting' || reconnecting
            ? statusNote || 'Reconectando...'
            : effectiveStatus === 'error'
              ? statusNote || 'Erro'
              : continuousListening
                ? 'Escuta: "Vortex"'
                : '';

  const showMeta =
    effectiveStatus !== 'idle' || continuousListening || reconnecting || Boolean(warningText);

  return (
    <div
      className="fixed z-40 flex flex-col items-center gap-1.5"
      style={{ transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`, left: 0, top: 0 }}
    >
      <div className="flex items-center gap-1.5 rounded-full border border-[#343844] bg-[#121317]/95 px-2 py-1.5 shadow-2xl backdrop-blur-md">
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

        <VortexCallSphere
          variant="mini"
          size={36}
          color={sphereColor}
          mode={sphereMode}
          energy={effectiveLevel}
          isAiSpeaking={effectiveStatus === 'speaking'}
          isUserSpeaking={effectiveStatus === 'listening'}
          isThinking={effectiveStatus === 'thinking'}
          ariaLabel="Esfera flutuante Vortex (Ctrl+Alt+V)"
          onClick={toggleMic}
        />

        <button
          type="button"
          onClick={toggleMic}
          disabled={transcribing}
          title={
            effectiveStatus === 'thinking'
              ? t.fpThinking
              : effectiveStatus === 'listening'
                ? t.recSend
                : continuousListening
                  ? 'Escuta contínua ("Vortex") · Ctrl+Alt+V'
                  : `${t.micTooltip} (Ctrl+Alt+V)`
          }
          className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-70 ${
            effectiveStatus === 'listening'
              ? 'bg-[#E53935] text-white shadow-[0_0_14px_rgba(229,57,53,0.55)]'
              : effectiveStatus === 'thinking'
                ? 'bg-[#2563EB] text-white'
                : effectiveStatus === 'speaking'
                  ? 'bg-[#0EA5E9] text-white shadow-[0_0_14px_rgba(14,165,233,0.55)]'
                  : reconnecting || effectiveStatus === 'reconnecting' || effectiveStatus === 'error'
                    ? 'bg-[#78350F] text-[#FDE68A]'
                    : continuousListening
                      ? 'border border-[#4ADE80]/40 bg-[#1B2720] text-[#86EFAC]'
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
          {(isMicOn || reconnecting) && (
            <span
              className={`absolute right-0.5 top-0.5 h-2 w-2 rounded-full border border-[#121317] ${
                reconnecting ? 'bg-[#F59E0B]' : 'bg-[#22C55E]'
              }`}
              title={reconnecting ? 'Reconectando microfone...' : 'Microfone ligado'}
            />
          )}
        </button>

        {showMeta && (
          <div className="flex min-w-[76px] max-w-[132px] flex-col justify-center px-1">
            <span className="truncate text-[11px] font-semibold leading-tight text-[#E4E7EC]">
              {statusLabel || 'Aviso'}
            </span>
            {warningText ? (
              <span className="truncate text-[10px] leading-tight text-[#FCD34D]">
                {warningText}
              </span>
            ) : null}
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
