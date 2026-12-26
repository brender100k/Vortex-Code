import React, { useRef, useState } from 'react';
import { Camera, GripVertical, Loader2, Lock, Mic, MicOff, Send, X } from 'lucide-react';
import { DEFAULT_SPHERE_COLOR } from '../lib/sphereColors';
import { getTranslations, type AppLanguage } from '../lib/i18n';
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
  micMuted?: boolean;
  reconnecting?: boolean;
  warningText?: string;
  onMoveEnd: (x: number, y: number) => void;
  onClose: () => void;
  onCancelVoice?: () => void;
  onToggleMic: () => void;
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
  micMuted = false,
  reconnecting = false,
  warningText = '',
  onMoveEnd,
  onClose,
  onCancelVoice,
  onToggleMic,
  onToggleLiveScreen,
}) => {
  const t = getTranslations(language);
  const [pos, setPos] = useState({ x: initialX, y: initialY });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null
  );

  if (!visible) return null;

  const effectiveStatus: FloatingVoiceStatus = voiceStatus;
  const effectiveLevel = audioLevel;
  const isMutedLocked = Boolean(
    micMuted || effectiveStatus === 'thinking' || effectiveStatus === 'speaking'
  );
  const isMicOn = Boolean(!isMutedLocked && (micActive || effectiveStatus === 'listening' || continuousListening));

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
    const nextX = Math.max(8, Math.min(window.innerWidth - 340, dragRef.current.origX + dx));
    const nextY = Math.max(8, Math.min(window.innerHeight - 76, dragRef.current.origY + dy));
    setPos({ x: nextX, y: nextY });
  };

  const handlePointerUp = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    onMoveEnd(Math.round(pos.x), Math.round(pos.y));
  };

  const statusLabel =
    effectiveStatus === 'listening'
      ? statusNote || t.fpListening
      : effectiveStatus === 'thinking'
        ? statusNote || 'Mic mutado'
        : effectiveStatus === 'speaking'
          ? statusNote || 'Falando · Mic mutado'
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
          size={40}
          color={sphereColor}
          mode={sphereMode}
          energy={effectiveLevel}
          isAiSpeaking={effectiveStatus === 'speaking'}
          isUserSpeaking={effectiveStatus === 'listening'}
          isThinking={effectiveStatus === 'thinking'}
          micMuted={isMutedLocked}
          ariaLabel="Esfera flutuante Vortex (Ctrl+Alt+V)"
          onClick={onToggleMic}
        />

        <button
          type="button"
          onClick={onToggleMic}
          disabled={isMutedLocked}
          title={
            isMutedLocked
              ? 'Microfone mutado até o Vortex terminar'
              : effectiveStatus === 'listening'
                ? `Microfone ligado · ${t.recSend} (ou X para desligar)`
                : continuousListening
                  ? 'Escuta contínua ("Vortex") · Ctrl+Alt+V'
                  : `${t.micTooltip} (Ctrl+Alt+V)`
          }
          className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors ${
            effectiveStatus === 'listening'
              ? 'bg-[#E53935] text-white shadow-[0_0_14px_rgba(229,57,53,0.55)]'
              : isMutedLocked
                ? 'cursor-not-allowed border border-[#F87171]/45 bg-[#2A1619] text-[#F87171]'
                : reconnecting || effectiveStatus === 'reconnecting' || effectiveStatus === 'error'
                  ? 'bg-[#78350F] text-[#FDE68A]'
                  : continuousListening
                    ? 'border border-[#4ADE80]/40 bg-[#1B2720] text-[#86EFAC]'
                    : 'bg-[#22252C] text-[#E4E7EC] hover:bg-[#2C3039]'
          }`}
        >
          {effectiveStatus === 'listening' ? (
            <Send className="h-4 w-4" />
          ) : isMutedLocked ? (
            <MicOff className="h-4 w-4" />
          ) : effectiveStatus === 'thinking' ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Mic className="h-4 w-4" />
          )}
          {(isMicOn || reconnecting || isMutedLocked) && (
            <span
              className={`absolute right-0.5 top-0.5 h-2 w-2 rounded-full border border-[#121317] ${
                isMutedLocked
                  ? 'bg-[#EF4444]'
                  : reconnecting
                    ? 'bg-[#F59E0B]'
                    : 'animate-pulse bg-[#22C55E]'
              }`}
              title={
                isMutedLocked
                  ? 'Microfone mutado até terminar'
                  : reconnecting
                    ? 'Reconectando microfone...'
                    : 'Microfone ligado'
              }
            />
          )}
        </button>

        {showMeta && (
          <div className="flex min-w-[80px] max-w-[144px] flex-col justify-center px-1">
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
              onCancelVoice?.();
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
    </div>
  );
};
