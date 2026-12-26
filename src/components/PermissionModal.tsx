import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldAlert,
  AlertTriangle,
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
  ShieldCheck,
  MousePointerClick,
} from 'lucide-react';
import { ACTION_LABELS, type VortexAction } from '../types/vortex';
import { getTranslations, type AppLanguage } from '../lib/i18n';

interface PermissionModalProps {
  action: VortexAction | null;
  language?: AppLanguage;
  onDecision: (decision: 'always' | 'once' | 'session_read' | 'deny', reason?: string) => void;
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
  screen_control: <MousePointerClick className="h-5 w-5 text-[#E53935]" />,
};

export const PermissionModal: React.FC<PermissionModalProps> = ({ action, language = 'pt', onDecision }) => {
  const t = getTranslations(language);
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
  const safety = action.safety;
  const needsUac = Boolean(action.requiresUac || safety?.needsUac);
  const canAllowReadSession = Boolean(
    isRunCommand &&
      safety?.isReadOnly &&
      !safety?.requiresAlwaysConfirm &&
      !needsUac
  );
  const formattedSize =
    typeof action.sizeBytes === 'number' && action.sizeBytes > 0
      ? action.sizeBytes >= 1024 * 1024
        ? `${(action.sizeBytes / (1024 * 1024)).toFixed(2)} MB`
        : `${Math.max(1, Math.round(action.sizeBytes / 1024))} KB`
      : '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vortex-perm-title"
    >
      <div className="max-h-[90vh] w-full max-w-[560px] overflow-y-auto rounded-2xl border border-[#30343E] bg-[#16171A] p-6 shadow-2xl">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#2F333C] bg-[#1E2026]">
            {ACTION_ICONS[action.type] || <ShieldAlert className="h-5 w-5 text-[#E53935]" />}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2
                id="vortex-perm-title"
                className="font-display text-base font-semibold text-white"
              >
                {isShutdown
                  ? t.permShutdownTitle
                  : isRestart
                    ? t.permRestartTitle
                    : isRunCommand
                      ? t.permCommandTitle
                      : t.permGenericTitle}
              </h2>
              {action.attempt && action.maxAttempts && (
                <span className="rounded bg-[#262933] px-2 py-0.5 text-[11px] font-medium text-[#FCA5A5]">
                  Tentativa {action.attempt}/{action.maxAttempts}
                </span>
              )}
            </div>
            <p className="mt-1 text-sm text-[#9AA2AE]">
              {isPowerCountdown
                ? isShutdown
                  ? t.permShutdownDesc
                  : t.permRestartDesc
                : isRunCommand
                  ? t.permCommandDesc
                  : ACTION_LABELS[action.type] || t.permGenericTitle}
            </p>
          </div>
        </div>

        {isPowerCountdown && (
          <div className="mt-4 rounded-xl border border-[#4A2326] bg-[#1B1113] p-3.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-[#FCA5A5]">
                <Clock className="h-3.5 w-3.5 text-[#E53935]" />
                <span>{t.permExpiresIn}</span>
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
              {t.permCountdownNote}
            </p>
          </div>
        )}

        <div className="mt-4 rounded-xl border border-[#272A32] bg-[#0F1012] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-medium text-[#B0B7C3]">{action.title}</p>
            {action.installTarget && (
              <span className="text-[11px] text-[#7DD3FC]">Programa: {action.installTarget}</span>
            )}
          </div>
          {(action.cwd || action.reason || action.description || action.source || formattedSize || action.signatureStatus) && (
            <div className="mt-2.5 space-y-1.5 rounded-lg border border-[#22252D] bg-[#14161B] px-3 py-2 text-[11.5px]">
              {action.cwd && (
                <p className="break-all text-[#C8CDD6]">
                  <span className="font-semibold text-[#8E96A4]">{t.permFolderLabel}: </span>
                  <span className="font-mono text-[#E4E7EC]">{action.cwd}</span>
                </p>
              )}
              {(action.reason || action.description) && (
                <p className="text-[#C8CDD6]">
                  <span className="font-semibold text-[#8E96A4]">{t.permReasonLabel}: </span>
                  {action.reason || action.description}
                </p>
              )}
              {action.source && (
                <p className="break-all text-[#C8CDD6]">
                  <span className="font-semibold text-[#8E96A4]">{t.permSourceLabel}: </span>
                  <span className="text-[#7DD3FC]">{action.source}</span>
                </p>
              )}
              {formattedSize && (
                <p className="text-[#C8CDD6]">
                  <span className="font-semibold text-[#8E96A4]">{t.permSizeLabel}: </span>
                  {formattedSize}
                </p>
              )}
              {action.signatureStatus && (
                <p className="text-[#C8CDD6]">
                  <span className="font-semibold text-[#8E96A4]">{t.permSignatureLabel}: </span>
                  <span className={action.signatureStatus === 'Valid' ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'}>
                    {action.signatureStatus === 'Valid' ? 'Válida (Authenticode)' : action.signatureStatus}
                  </span>
                </p>
              )}
            </div>
          )}
          <pre className="mt-2.5 max-h-48 overflow-auto whitespace-pre-wrap break-all font-mono text-xs text-[#E4E7EC]">
            {(() => {
              if (action.type !== 'screen_control') return action.payload;
              try {
                const sc = JSON.parse(action.payload) as Record<string, unknown>;
                const parts = [
                  `Operação: ${String(sc.op || 'click')}`,
                  sc.target ? `Alvo: ${String(sc.target)}` : '',
                  typeof sc.x === 'number' && typeof sc.y === 'number' ? `Posição (0-1000): x=${sc.x}, y=${sc.y}` : '',
                  sc.text ? `Texto: "${String(sc.text)}"${sc.pressEnter ? ' (+ Enter)' : ''}` : '',
                  sc.key ? `Tecla/atalho: ${String(sc.key)}` : '',
                  sc.direction ? `Direção: ${sc.direction === 'up' ? 'para cima' : 'para baixo'}` : '',
                ].filter(Boolean);
                return parts.join('\n');
              } catch {
                return action.payload;
              }
            })()}
          </pre>
        </div>

        {needsUac && isRunCommand && (
          <div className="mt-3 flex items-start gap-2.5 rounded-xl border border-[#4B3A1D] bg-[#1E180F] px-3.5 py-2.5 text-xs text-[#FCD34D]">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#F59E0B]" />
            <span>
              Este comando solicitará permissão de Administrador pelo aviso nativo do Windows (UAC). O Vortex Code continua rodando normalmente sem privilégios fixos.
            </span>
          </div>
        )}

        {safety && safety.warnings.length > 0 && (
          <div className="mt-3 space-y-1.5 rounded-xl border border-[#5B2326] bg-[#211214] px-3.5 py-2.5 text-xs text-[#FCA5A5]">
            <div className="flex items-center gap-1.5 font-semibold text-[#F87171]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span>Avisos de segurança detectados</span>
            </div>
            {safety.warnings.map((w, idx) => (
              <p key={idx} className="leading-relaxed text-[#FECACA]">
                • {w}
              </p>
            ))}
          </div>
        )}

        {safety && safety.lines.length > 0 && (
          <div className="mt-3 rounded-xl border border-[#272A32] bg-[#121418] p-3">
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[#8E96A4]">
              O que cada comando faz
            </p>
            <div className="max-h-36 space-y-2 overflow-y-auto pr-1 text-xs">
              {safety.lines.map((item, idx) => (
                <div
                  key={idx}
                  className={`rounded-lg border px-2.5 py-2 ${
                    item.danger
                      ? 'border-[#5B2326] bg-[#201214]'
                      : 'border-[#23262E] bg-[#17191E]'
                  }`}
                >
                  <p className="truncate font-mono text-[11px] text-[#E4E7EC]">{item.line}</p>
                  <p className="mt-0.5 text-[11.5px] text-[#A1A9B5]">{item.summary}</p>
                  {item.danger && (
                    <p className="mt-0.5 text-[11px] font-medium text-[#FCA5A5]">{item.danger}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {isCritical && !isPowerCountdown && (
          <p className="mt-3 text-xs text-[#9AA2AE]">
            {isRunCommand
              ? 'Por segurança, o antivírus e o firewall nunca são desativados, e comandos só executam após sua confirmação.'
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
                <span>{t.confirm}</span>
              </button>
              <button
                type="button"
                onClick={() => onDecision('deny', 'Cancelled')}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#323640] bg-[#1E2026] px-4 py-2.5 text-sm font-medium text-[#E4E7EC] transition-colors hover:bg-[#272A32]"
              >
                <X className="h-4 w-4" />
                <span>{t.cancel}</span>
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
                <span>{t.permAllowBtn}</span>
              </button>
              <button
                type="button"
                disabled={!canAllowReadSession}
                onClick={() => onDecision('session_read')}
                title={!canAllowReadSession ? t.permAlwaysConfirmNote : undefined}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#323640] bg-[#1E2026] px-4 py-2.5 text-sm font-medium text-[#DCE0E8] transition-colors hover:bg-[#272A32] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ShieldCheck className="h-4 w-4 text-[#7DD3FC]" />
                <span>{t.permAllowReadSession}</span>
              </button>
              {!canAllowReadSession && (
                <p className="text-center text-[11px] text-[#8E96A4]">{t.permAlwaysConfirmNote}</p>
              )}
              <button
                type="button"
                onClick={() => onDecision('deny')}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#3A2224] bg-[#1A1214] px-4 py-2.5 text-sm font-medium text-[#FCA5A5] transition-colors hover:bg-[#271619]"
              >
                <X className="h-4 w-4" />
                <span>{t.permDeny}</span>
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
                <span>{t.permAllowAlways}</span>
              </button>
              <button
                type="button"
                onClick={() => onDecision('once')}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#323640] bg-[#1E2026] px-4 py-2.5 text-sm font-medium text-[#F2F3F5] transition-colors hover:bg-[#272A32]"
              >
                <span>{t.permAllowOnce}</span>
              </button>
              <button
                type="button"
                onClick={() => onDecision('deny')}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#3A2224] bg-[#1A1214] px-4 py-2.5 text-sm font-medium text-[#FCA5A5] transition-colors hover:bg-[#271619]"
              >
                <X className="h-4 w-4" />
                <span>{t.permDeny}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
