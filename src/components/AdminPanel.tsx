import React, { useEffect, useState } from 'react';
import { sendEmailVerification, type User } from 'firebase/auth';
import { Check, Download, Loader2, Shield, Users } from 'lucide-react';
import { loadAllUsersForAdmin, loadSystemConfig, saveSystemConfig } from '../lib/vortexStore';
import { EXTENSION_VERSION, type SystemConfig, type UserProfile } from '../types/vortex';

interface AdminPanelProps {
  user: User;
}

export const AdminPanel: React.FC<AdminPanelProps> = ({ user }) => {
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [config, setConfig] = useState<SystemConfig>({
    announcement: '',
    extensionVersion: EXTENSION_VERSION,
    maintenanceMode: false,
    updatedBy: user.email || '',
  });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [message, setMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const cfg = await loadSystemConfig();
        if (!cancelled && cfg) setConfig(cfg);

        if (user.emailVerified) {
          const list = await loadAllUsersForAdmin();
          if (!cancelled) setUsers(list);
        }
      } catch (err) {
        if (!cancelled) {
          setMessage({
            kind: 'error',
            text: err instanceof Error ? err.message : 'Verifique seu e-mail para liberar leitura total de admin.',
          });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user.emailVerified]);

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const saved = await saveSystemConfig(user.email || 'brender2028@gmail.com', config);
      setConfig(saved);
      setMessage({ kind: 'ok', text: 'Configuração global do Vortex Code salva com sucesso!' });
    } catch (err) {
      setMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Confirme a verificação do e-mail de administrador primeiro.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSendVerification = async () => {
    setVerifying(true);
    setMessage(null);
    try {
      await sendEmailVerification(user);
      setMessage({
        kind: 'ok',
        text: 'E-mail de verificação enviado! Confirme no seu e-mail e entre novamente para ativar privilégios totais.',
      });
    } catch (err) {
      setMessage({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Não foi possível enviar a verificação.',
      });
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#2C3039] bg-[#131417] p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#E53935]/15 text-[#E53935]">
              <Shield className="h-4 w-4" />
            </div>
            <div>
              <h4 className="font-display text-sm font-semibold text-white">
                Painel do Administrador
              </h4>
              <p className="text-xs text-[#8E96A4]">
                Conta proprietária: {user.email} ·{' '}
                {user.emailVerified ? 'E-mail verificado' : 'Verificação pendente'}
              </p>
            </div>
          </div>

          {!user.emailVerified && (
            <button
              type="button"
              onClick={() => void handleSendVerification()}
              disabled={verifying}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#E53935] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#DC2626] disabled:opacity-60"
            >
              {verifying && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>Verificar e-mail Admin</span>
            </button>
          )}
        </div>
      </div>

      {message && (
        <div
          className={`rounded-xl border px-3.5 py-2.5 text-xs ${
            message.kind === 'ok'
              ? 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#86EFAC]'
              : 'border-[#E53935]/40 bg-[#E53935]/10 text-[#FCA5A5]'
          }`}
        >
          {message.text}
        </div>
      )}

      {/* Global Controls */}
      <form
        onSubmit={handleSaveConfig}
        className="space-y-3 rounded-xl border border-[#272A32] bg-[#131417] p-4"
      >
        <h5 className="font-display text-sm font-semibold text-white">
          Configuração global do aplicativo
        </h5>
        <div>
          <label className="mb-1 block text-xs text-[#9AA2AE]">
            Aviso exibido para todos os usuários
          </label>
          <input
            type="text"
            value={config.announcement}
            onChange={(e) => setConfig((prev) => ({ ...prev, announcement: e.target.value }))}
            placeholder="Ex.: Nova atualização da extensão v1.1.0 disponível!"
            className="w-full rounded-lg border border-[#2A2D35] bg-[#0F1012] px-3 py-2 text-xs text-[#F2F3F5] placeholder-[#5B6370]"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#B0B7C3]">
            <span>Versão da extensão:</span>
            <span className="font-mono text-white">v{config.extensionVersion || EXTENSION_VERSION}</span>
          </div>
          <label className="flex items-center gap-2 text-xs text-[#DCE0E8]">
            <input
              type="checkbox"
              checked={config.maintenanceMode}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, maintenanceMode: e.target.checked }))
              }
              className="rounded border-[#353841] bg-[#0F1012]"
            />
            <span>Modo manutenção</span>
          </label>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <a
            href="/api/extension/download"
            download={`vortex-code-extension-v${EXTENSION_VERSION}.zip`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#30343E] bg-[#1B1D22] px-3 py-2 text-xs text-[#E4E7EC] hover:bg-[#252830]"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Baixar extensão v{EXTENSION_VERSION}</span>
          </a>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F2F3F5] px-4 py-2 text-xs font-medium text-[#0F1012] hover:bg-white disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
            <span>Salvar configuração</span>
          </button>
        </div>
      </form>

      {/* Registered Users */}
      <div className="rounded-xl border border-[#272A32] bg-[#131417] p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-[#9AA2AE]" />
            <h5 className="font-display text-sm font-semibold text-white">Contas registradas</h5>
          </div>
          <span className="font-mono text-xs text-[#8E96A4] tabular-nums">{users.length}</span>
        </div>

        {loading ? (
          <div className="flex items-center gap-2 py-4 text-xs text-[#8E96A4]">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>Carregando contas...</span>
          </div>
        ) : !user.emailVerified ? (
          <p className="text-xs text-[#8E96A4]">
            Clique em “Verificar e-mail Admin” acima para liberar a listagem segura de contas pelo
            Firebase.
          </p>
        ) : users.length === 0 ? (
          <p className="text-xs text-[#8E96A4]">Nenhuma conta listada no momento.</p>
        ) : (
          <div className="divide-y divide-[#22252C]">
            {users.map((u) => (
              <div key={u.ownerId} className="flex items-center justify-between py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="truncate font-medium text-[#E4E7EC]">{u.displayName}</p>
                  <p className="truncate text-[#7E8794]">{u.email}</p>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-[#8E96A4]">
                  {u.activeModel}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
