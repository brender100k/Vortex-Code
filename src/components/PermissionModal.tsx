import React from 'react';
import { ShieldAlert, Terminal, Globe, Camera, Power, Music2, Check, X } from 'lucide-react';
import { ACTION_LABELS, type VortexAction } from '../types/vortex';

interface PermissionModalProps {
  action: VortexAction | null;
  onDecision: (decision: 'always' | 'once' | 'deny') => void;
}

const ACTION_ICONS: Record<string, React.ReactNode> = {
  powershell: <Terminal className="h-5 w-5 text-[#E53935]" />,
  system_power: <Power className="h-5 w-5 text-[#E53935]" />,
  screenshot: <Camera className="h-5 w-5 text-[#E53935]" />,
  youtube_play: <Music2 className="h-5 w-5 text-[#E53935]" />,
  spotify_play: <Music2 className="h-5 w-5 text-[#E53935]" />,
  open_url: <Globe className="h-5 w-5 text-[#E53935]" />,
  browser_control: <Globe className="h-5 w-5 text-[#E53935]" />,
};

export const PermissionModal: React.FC<PermissionModalProps> = ({ action, onDecision }) => {
  if (!action) return null;

  const isCritical = action.type === 'system_power' || action.type === 'powershell';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vortex-perm-title"
    >
      <div className="w-full max-w-[460px] rounded-2xl border border-[#30343E] bg-[#16171A] p-6 shadow-2xl">
        <div className="flex items-start gap-3.5">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#2F333C] bg-[#1E2026]">
            {ACTION_ICONS[action.type] || <ShieldAlert className="h-5 w-5 text-[#E53935]" />}
          </div>
          <div className="min-w-0 flex-1">
            <h2
              id="vortex-perm-title"
              className="font-display text-base font-semibold text-white"
            >
              Solicitação de permissão
            </h2>
            <p className="mt-1 text-sm text-[#9AA2AE]">
              {ACTION_LABELS[action.type] || 'O Vortex Code precisa de autorização, senhor.'}
            </p>
          </div>
        </div>

        <div className="mt-5 rounded-xl border border-[#272A32] bg-[#0F1012] p-4">
          <p className="text-xs font-medium text-[#B0B7C3]">{action.title}</p>
          {action.description && (
            <p className="mt-1 text-xs text-[#7E8794]">{action.description}</p>
          )}
          <pre className="mt-2.5 overflow-x-auto whitespace-pre-wrap break-all font-mono text-xs text-[#E4E7EC]">
            {action.payload}
          </pre>
        </div>

        {isCritical && (
          <p className="mt-3 text-xs text-[#F87171]">
            Atenção, senhor: esta ação altera o estado do sistema ou executa comandos no Windows.
          </p>
        )}

        <div className="mt-5 flex flex-col gap-2">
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
        </div>
      </div>
    </div>
  );
};
