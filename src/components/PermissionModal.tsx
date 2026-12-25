import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldAlert,
  Terminal,
  Globe,
  Camera,
  Power,
  RotateCcw,
  Music2,
  Check,
  X,
  Lock,
  Play,
  Clock,
} from 'lucide-react';
import { ACTION_LABELS, type VortexAction } from '../types/vortex';

interface PermissionModalProps {
  action: VortexAction | null;
  onDecision: (decision: 'always' | 'once' | 'deny', reason?: string) => void;
}

const POWER_CONFIRM_SECONDS = 30;

const ACTION_ICONS: Record<string, React.ReactNode> = {
  run_command: <Terminal className="h-5 w-5 text-[#E53935]" />,
  powershell: <Terminal className="h-5 w-5 text-[#E53935]" />,
  lock_screen: <Lock className="h-5 w-5 text-[#E53935]" />,
  shutdown: <Power className="h-5 w-5 text-[#E53935]" />,
  restart: <RotateCcw className="h-5 w-5 text-[#E53935]" />,
  system_power: <Power className="h-5 w-5 text-[#E53935]" />,
  screenshot: <Camera className="h-5 w-5 text-[#E53935]" />,
  youtube_play: <Music2 className="h-5 w-5 text-[#E53935]" />,
  spotify_play: <Music2 className="h-5 w-5 text-[#E53935]" />,
  open_url: <Globe className="h-5 w-5 text-[#E53935]" />,
  browser_control: <Globe className="h-5 w-5 text-[#E53935]" />,
};

export const PermissionModal: React.FC<PermissionModalProps> = ({ action, onDecision }) => {
  const [secondsLeft, setSecondsLeft] = useState(POWER_CONFIRM_SECONDS);
  const timedOutRef = useRef(false);
  const onDecisionRef = useRef(onDecision);

  useEffect(() => {
    onDecisionRef.current = onDecision;
  }, [onDecision]);

  const isShutdown = action?.type === 'shutdown';
  const isRestart = action?.type === 'restart';
  const isPowerCountdown = isShutdown || isRestart;

  useEffect(() => {
    if (!action || !isPowerCountdown) {
      setSecondsLeft(POWER_CONFIRM_SECONDS);
      timedOutRef.current = false;
      return;
    }

    setSecondsLeft(POWER_CONFIRM_SECONDS);
    timedOutRef.current = false;

    let remaining = POWER_CONFIRM_SECONDS;
    const timer = window.setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        window.clearInterval(timer);
        setSecondsLeft(0);
        if (!timedOutRef.current) {
          timedOutRef.current = true;
          // NEVER shut down or restart when countdown expires without clicking Confirmar
          window.setTimeout(() => {
            onDecisionRef.current(
              'deny',
              'Tempo esgotado (30 segundos) sem clique em Confirmar. Ação cancelada automaticamente.'
            );
          }, 0);
        }
        return;
      }
      setSecondsLeft(remaining);
    }, 1000);

    return () => window.clearInterval(timer);
  }, [action, isPowerCountdown]);

  if (!action) return null;

  const isRunCommand = action.type === 'run_command' || action.type === 'powershell';
  const isCritical = isRunCommand || isPowerCountdown || action.type === 'system_power';
  const progressPct = Math.max(0, Math.min(100, (secondsLeft / POWER_CONFIRM_SECONDS) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vortex-perm-title"
    >
      <div className="w-full max-w-[520px] rounded-2xl border border-[#30343E] bg-[#16171A] p-6 shadow-2xl">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#2F333C] bg-[#1E2026]">
            {ACTION_ICONS[action.type] || <ShieldAlert className="h-5 w-5 text-[#E53935]" />}
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id="vortex-perm-title"
              className="font-display text-base font-semibold text-white"
            >
              {isShutdown
                ? 'Confirmar desligamento do PC'
                : isRestart
                  ? 'Confirmar reinicialização do PC'
                  : isRunCommand
                    ? 'Confirmar comando PowerShell'
                    : 'Solicitação de permissão'}
            </h2>
            <p className="mt-1 text-sm text-[#9AA2AE]">
              {isPowerCountdown
                ? isShutdown
                  ? 'O computador só será desligado se o senhor clicar em Confirmar.'
                  : 'O computador só será reiniciado se o senhor clicar em Confirmar.'
                : isRunCommand
                  ? 'Revise o comando exato antes de executar no seu Windows, senhor.'
                  : ACTION_LABELS[action.type] || 'O Vortex Code precisa de autorização, senhor.'}
            </p>
          </div>
        </div>

        {isPowerCountdown && (
          <div className="mt-4 rounded-xl border border-[#4A2326] bg-[#1B1113] p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#FCA5A5]">
                <Clock className="h-3.5 w-3.5 text-[#E53935]" />
                <span>Confirmação expira em</span>
              </span>
              <span className="font-mono text-sm font-semibold text-white tabular-nums">
                {secondsLeft}s
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#2C1B1E]">
              <div
                className="h-full rounded-full bg-[#E53935] transition-all duration-1000 ease-linear"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="mt-2 text-[11px] text-[#B89DA1]">
              Sem clique em <strong className="text-white">Confirmar</strong>, a ação será cancelada
              automaticamente ao final dos 30 segundos.
            </p>
          </div>
        )}

        <div className="mt-4 rounded-xl border border-[#272A32] bg-[#0F1012] p-4">
          <p className="text-xs font-medium text-[#B0B7C3]">{action.title}</p>
          {action.description && (
            <p className="mt-1 text-xs text-[#7E8794]">{action.description}</p>
          )}
          <pre className="mt-2.5 max-h-56 overflow-auto whitespace-pre-wrap break-all font-mono text-xs text-[#E4E7EC]">
            {action.payload}
          </pre>
        </div>

        {isCritical && !isPowerCountdown && (
          <p className="mt-3 text-xs text-[#F87171]">
            {isRunCommand
              ? 'Por segurança, comandos PowerShell sempre pedem sua confirmação antes de rodar e nunca aceitam instruções de páginas ou arquivos.'
              : 'Atenção, senhor: esta ação altera o estado do sistema ou executa comandos no Windows.'}
          </p>
        )}

        <div className="mt-5 flex flex-col gap-2">
          {isPowerCountdown ? (
            <>
              <button
                type="button"
                onClick={() => onDecision('once')}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E53935] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#DC2626]"
              >
                {isShutdown ? <Power className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />}
                <span>Confirmar</span>
              </button>
              <button
                type="button"
                onClick={() => onDecision('deny', 'Cancelado pelo senhor antes da execução.')}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#323640] bg-[#1E2026] px-4 py-2.5 text-sm font-medium text-[#E4E7EC] transition-colors hover:bg-[#272A32]"
              >
                <X className="h-4 w-4" />
                <span>Cancelar</span>
              </button>
            </>
          ) : isRunCommand ? (
            <>
              <button
                type="button"
                onClick={() => onDecision('once')}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#E53935] px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[#DC2626]"
              >
                <Play className="h-4 w-4" />
                <span>Executar comando agora</span>
              </button>
              <button
                type="button"
                onClick={() => onDecision('deny')}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#323640] bg-[#1E2026] px-4 py-2.5 text-sm font-medium text-[#E4E7EC] transition-colors hover:bg-[#272A32]"
              >
                <X className="h-4 w-4" />
                <span>Cancelar</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onDecision('always')}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#F2F3F5] px-4 py-2.5 text-sm font-medium text-[#0F1012] transition-colors hover:bg-white"
              >
                <Check className="h-4 w-4" />
                <span>Permitir para sempre</span>
              </button>
              <button
                type="button"
                onClick={() => onDecision('once')}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#323640] bg-[#1E2026] px-4 py-2.5 text-sm font-medium text-[#F2F3F5] transition-colors hover:bg-[#272A32]"
              >
                <span>Permitir só para agora</span>
              </button>
              <button
                type="button"
                onClick={() => onDecision('deny')}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#3A2224] bg-[#1A1214] px-4 py-2.5 text-sm font-medium text-[#FCA5A5] transition-colors hover:bg-[#271619]"
              >
                <X className="h-4 w-4" />
                <span>Negar permissão</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
