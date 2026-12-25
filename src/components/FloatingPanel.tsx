import React, { useRef, useState } from 'react';
import { Camera, GripVertical, Loader2, Lock, Mic, MicOff, X } from 'lucide-react';
import {
  createSpeechRecognizer,
  isDesktopElectron,
  startAudioRecording,
  transcribeAudioBlob,
  type RecordedAudioSession,
} from '../lib/speech';

interface FloatingPanelProps {
  visible: boolean;
  initialX: number;
  initialY: number;
  hasVision: boolean;
  liveScreenActive: boolean;
  groqApiKey?: string;
  geminiApiKey?: string;
  hasGeminiKey?: boolean;
  preferredSttProvider?: 'groq' | 'gemini';
  onMoveEnd: (x: number, y: number) => void;
  onClose: () => void;
  onQuickVoiceSend: (text: string) => void;
  onToggleLiveScreen: () => Promise<void>;
}

export const FloatingPanel: React.FC<FloatingPanelProps> = ({
  visible,
  initialX,
  initialY,
  hasVision,
  liveScreenActive,
  groqApiKey,
  geminiApiKey,
  hasGeminiKey,
  preferredSttProvider,
  onMoveEnd,
  onClose,
  onQuickVoiceSend,
  onToggleLiveScreen,
}) => {
  const [pos, setPos] = useState({ x: initialX, y: initialY });
  const [listening, setListening] = useState(false);
  const [transcribing, setTranscribing] = useState(false);
  const [liveText, setLiveText] = useState('');
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );
  const recRef = useRef<ReturnType<typeof createSpeechRecognizer>>(null);
  const mediaSessionRef = useRef<RecordedAudioSession | null>(null);
  const textRef = useRef('');
  const silenceRef = useRef<number | null>(null);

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
    const nextX = Math.max(8, Math.min(window.innerWidth - 230, dragRef.current.origX + dx));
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

  const stopAndSendMic = async () => {
    if (silenceRef.current !== null) {
      window.clearTimeout(silenceRef.current);
      silenceRef.current = null;
    }

    if (isDesktopElectron() && mediaSessionRef.current) {
      const session = mediaSessionRef.current;
      mediaSessionRef.current = null;
      setListening(false);
      setTranscribing(true);
      setLiveText('Transcrevendo...');
      try {
        const recorded = await session.stop();
        if (!recorded || recorded.blob.size < 300) {
          showTempNote('Áudio muito curto. Fale novamente.');
          return;
        }
        const res = await transcribeAudioBlob({
          blob: recorded.blob,
          mimeType: recorded.mimeType,
          groqApiKey,
          geminiApiKey,
          preferredProvider: preferredSttProvider,
          language: 'pt-BR',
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
    const sent = textRef.current.trim();
    textRef.current = '';
    setLiveText('');
    if (sent) onQuickVoiceSend(sent);
  };

  const toggleMic = () => {
    if (transcribing) return;
    if (listening) {
      void stopAndSendMic();
      return;
    }

    if (isDesktopElectron()) {
      if (!groqApiKey && !geminiApiKey && !hasGeminiKey) {
        showTempNote('Adicione chave Groq ou AI Studio em Configurações.', 4500);
        return;
      }
      void (async () => {
        const session = await startAudioRecording({
          onError: (msg) => showTempNote(msg, 4200),
        });
        if (!session) return;
        mediaSessionRef.current = session;
        setListening(true);
        setLiveText('Gravando... clique para enviar');
      })();
      return;
    }

    const rec = createSpeechRecognizer({
      continuous: true,
      onTranscript: (t) => {
        textRef.current = t;
        setLiveText(t);
        if (t.length > 0) {
          if (silenceRef.current !== null) window.clearTimeout(silenceRef.current);
          silenceRef.current = window.setTimeout(() => {
            void stopAndSendMic();
          }, 1300);
        }
      },
      onEnd: () => {
        setListening(false);
      },
    });
    if (!rec) return;
    recRef.current = rec;
    textRef.current = '';
    setLiveText('');
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  };

  return (
    <div
      className="fixed z-40 flex flex-col items-center gap-1.5"
      style={{ transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`, left: 0, top: 0 }}
    >
      <div className="flex items-center gap-1 rounded-full border border-[#343844] bg-[#16171A]/95 px-2 py-1.5 shadow-2xl backdrop-blur-md">
        <div
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="flex cursor-grab items-center gap-1 px-1 text-[#7E8794] active:cursor-grabbing"
          title="Arraste para mover o painel flutuante"
        >
          <GripVertical className="h-4 w-4" />
        </div>

        <button
          type="button"
          onClick={toggleMic}
          disabled={transcribing}
          title={
            transcribing
              ? 'Transcrevendo áudio...'
              : listening
                ? 'Parar e enviar comando'
                : isDesktopElectron()
                  ? 'Gravar comando em português (clique para parar e enviar)'
                  : 'Falar comando rápido (envia automático ao pausar)'
          }
          className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors disabled:opacity-60 ${
            listening
              ? 'bg-[#E53935] text-white'
              : 'bg-[#22252C] text-[#E4E7EC] hover:bg-[#2C3039]'
          }`}
        >
          {transcribing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : listening ? (
            <MicOff className="h-4 w-4" />
          ) : (
            <Mic className="h-4 w-4" />
          )}
        </button>

        <button
          type="button"
          onClick={() => void onToggleLiveScreen()}
          disabled={!hasVision}
          title={
            !hasVision
              ? 'Bloqueado: o modelo selecionado não possui visão'
              : liveScreenActive
                ? 'Tela ao vivo ATIVA (verde) — clique para parar'
                : 'Ativar visão de tela ao vivo para a IA'
          }
          className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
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
          onClick={onClose}
          title="Ocultar painel flutuante"
          className="flex h-7 w-7 items-center justify-center rounded-full text-[#7E8794] transition-colors hover:bg-[#23262E] hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {liveScreenActive && hasVision && (
        <div className="rounded-lg border border-[#16A34A]/50 bg-[#052E16]/95 px-2.5 py-0.5 text-[11px] font-medium text-[#86EFAC]">
          IA vendo sua tela ao vivo
        </div>
      )}

      {liveText && (
        <div className="max-w-[260px] truncate rounded-lg border border-[#2C3038] bg-[#16171A]/95 px-2.5 py-1 text-xs text-[#DCE0E8] shadow-lg">
          {liveText}
        </div>
      )}
    </div>
  );
};
