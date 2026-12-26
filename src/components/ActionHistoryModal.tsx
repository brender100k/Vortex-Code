import React, { useMemo, useState } from 'react';
import {
  AppWindow,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  History,
  Lock,
  Power,
  RotateCcw,
  ShieldAlert,
  Square,
  Terminal,
  Trash2,
  X,
  MousePointerClick,
} from 'lucide-react';
import type { ActionHistoryEntry, ActionHistoryStatus } from '../types/vortex';
import { getTranslations, type AppLanguage } from '../lib/i18n';

interface ActionHistoryModalProps {
  open: boolean;
  onClose: () => void;
  language?: AppLanguage;
  entries: ActionHistoryEntry[];
  isDesktop: boolean;
  onStopAction: (actionId: string) => void;
  onClearHistory: () => void;
}

type FilterId = 'all' | 'success' | 'issues' | 'blocked';

const STATUS_META: Record<
  ActionHistoryStatus,
  { label: string; badgeClass: string }
> = {
  pending_confirm: {
    label: 'Aguardando confirmação',
    badgeClass: 'border-[#4B3F22] bg-[#1F1A10] text-[#FCD34D]',
  },
  running: {
    label: 'Executando',
    badgeClass: 'border-[#254463] bg-[#111C28] text-[#7DD3FC]',
  },
  success: {
    label: 'Sucesso',
    badgeClass: 'border-[#1E462C] bg-[#102016] text-[#86EFAC]',
  },
  error: {
    label: 'Erro',
    badgeClass: 'border-[#5B2326] bg-[#221214] text-[#FCA5A5]',
  },
  cancelled: {
    label: 'Cancelada',
    badgeClass: 'border-[#333742] bg-[#1B1D23] text-[#9AA2AE]',
  },
  stopped: {
    label: 'Parada',
    badgeClass: 'border-[#5A341C] bg-[#23160E] text-[#FDBA74]',
  },
  blocked: {
    label: 'Bloqueada',
    badgeClass: 'border-[#6E2025] bg-[#261114] text-[#F87171]',
  },
};

function formatTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return iso;
  }
}

function formatDuration(ms?: number): string {
  if (typeof ms !== 'number' || Number.isNaN(ms)) return '';
  if (ms < 1000) return `${Math.max(1, Math.round(ms))} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

function getActionIcon(type: ActionHistoryEntry['type']) {
  if (type === 'open_app') return <AppWindow className="h-4 w-4 text-[#DCE0E8]" />;
  if (type === 'lock_screen') return <Lock className="h-4 w-4 text-[#DCE0E8]" />;
  if (type === 'shutdown') return <Power className="h-4 w-4 text-[#E53935]" />;
  if (type === 'restart') return <RotateCcw className="h-4 w-4 text-[#FDBA74]" />;
  if (type === 'screen_control') return <MousePointerClick className="h-4 w-4 text-[#86EFAC]" />;
  return <Terminal className="h-4 w-4 text-[#E53935]" />;
}

function getActionTypeLabel(type: ActionHistoryEntry['type']): string {
  if (type === 'open_app') return 'Abrir aplicativo';
  if (type === 'lock_screen') return 'Bloquear tela';
  if (type === 'shutdown') return 'Desligar PC';
  if (type === 'restart') return 'Reiniciar PC';
  if (type === 'screen_control') return 'Controle de tela';
  return 'PowerShell';
}

export const ActionHistoryModal: React.FC<ActionHistoryModalProps> = ({
  open,
  onClose,
  language = 'pt',
  entries,
  isDesktop,
  onStopAction,
  onClearHistory,
}) => {
  const t = getTranslations(language);
  const [filter, setFilter] = useState<FilterId>('all');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    if (filter === 'all') return entries;
    if (filter === 'success') return entries.filter((e) => e.status === 'success');
    if (filter === 'blocked') return entries.filter((e) => e.status === 'blocked');
    return entries.filter(
      (e) => e.status === 'error' || e.status === 'stopped' || e.status === 'cancelled'
    );
  }, [entries, filter]);

  const counts = useMemo(
    () => ({
      all: entries.length,
      success: entries.filter((e) => e.status === 'success').length,
      issues: entries.filter(
        (e) => e.status === 'error' || e.status === 'stopped' || e.status === 'cancelled'
      ).length,
      blocked: entries.filter((e) => e.status === 'blocked').length,
    }),
    [entries]
  );

  if (!open) return null;

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
    } catch {
      // ignore
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="vortex-history-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[85vh] w-full max-w-[720px] flex-col overflow-hidden rounded-2xl border border-[#2D313B] bg-[#141518] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-[#23262D] px-5 py-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#2E323C] bg-[#1B1D22]">
              <History className="h-4 w-4 text-[#E53935]" />
            </div>
            <div className="min-w-0">
              <h2
                id="vortex-history-title"
                className="truncate font-display text-base font-semibold text-white"
              >
                {t.historyTitle}
              </h2>
              <p className="truncate text-xs text-[#7E8794]">
                {isDesktop ? t.historySubtitleDesktop : t.historySubtitleWeb}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {entries.length > 0 && (
              <button
                type="button"
                onClick={onClearHistory}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#2E323C] bg-[#1B1D22] px-2.5 py-1.5 text-xs font-medium text-[#9AA2AE] transition-colors hover:border-[#4A2629] hover:text-[#FCA5A5]"
                title={t.clear}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{t.clear}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#7E8794] transition-colors hover:bg-[#1E2026] hover:text-white"
              aria-label={t.close}
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[#20232A] bg-[#111215] px-5 py-2.5">
          {(
            [
              { id: 'all', label: t.historyAll(counts.all) },
              { id: 'success', label: t.historySuccess(counts.success) },
              { id: 'issues', label: t.historyIssues(counts.issues) },
              { id: 'blocked', label: t.historyBlocked(counts.blocked) },
            ] as Array<{ id: FilterId; label: string }>
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                filter === item.id
                  ? 'border-[#3C414E] bg-[#22252C] text-white'
                  : 'border-transparent bg-transparent text-[#8B93A1] hover:bg-[#1A1C21] hover:text-[#DCE0E8]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {/* List */}
        <div className="min-h-[240px] flex-1 overflow-y-auto px-5 py-4">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-14 text-center">
              <History className="mb-3 h-8 w-8 text-[#3E4451]" />
              <p className="text-sm font-medium text-[#C8CDD6]">
                {t.historyEmpty}
              </p>
              <p className="mt-1 max-w-sm text-xs text-[#7E8794]">
                {t.historyEmptyHint}
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((entry) => {
                const meta = STATUS_META[entry.status] || STATUS_META.error;
                const isOpen = Boolean(expanded[entry.id]);
                const hasDetails = Boolean(
                  entry.output?.trim() || entry.error?.trim() || entry.sourceBlockedReason
                );
                return (
                  <div
                    key={entry.id}
                    className="rounded-xl border border-[#252830] bg-[#181A1F] p-3.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#2C3039] bg-[#121317]">
                          {getActionIcon(entry.type)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-medium text-white">
                              {entry.title || getActionTypeLabel(entry.type)}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10.5px] font-medium ${meta.badgeClass}`}
                            >
                              {t.historyStatus[entry.status] || meta.label}
                            </span>
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#7E8794]">
                            <span>{getActionTypeLabel(entry.type)}</span>
                            <span className="inline-flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {formatTime(entry.createdAt)}
                            </span>
                            {typeof entry.durationMs === 'number' && (
                              <span>· {formatDuration(entry.durationMs)}</span>
                            )}
                            {typeof entry.exitCode === 'number' && (
                              <span>{t.historyExitCode(entry.exitCode)}</span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {entry.status === 'running' && (
                          <button
                            type="button"
                            onClick={() => onStopAction(entry.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E53935]/60 bg-[#E53935]/15 px-2.5 py-1 text-[11px] font-medium text-[#FCA5A5] transition-colors hover:bg-[#E53935]/25"
                          >
                            <Square className="h-3 w-3 fill-current" />
                            <span>{t.stop}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleCopy(entry.id, entry.payload)}
                          className="inline-flex items-center gap-1 rounded-md border border-[#2B2F39] bg-[#121317] px-2 py-1 text-[11px] text-[#9AA2AE] hover:text-white"
                          title="Copiar comando/alvo"
                        >
                          {copiedId === entry.id ? (
                            <Check className="h-3 w-3 text-[#4ADE80]" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                        </button>
                        {hasDetails && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpanded((prev) => ({ ...prev, [entry.id]: !prev[entry.id] }))
                            }
                            className="inline-flex items-center gap-1 rounded-md border border-[#2B2F39] bg-[#121317] px-2 py-1 text-[11px] text-[#9AA2AE] hover:text-white"
                            title={isOpen ? 'Ocultar saída' : 'Ver saída'}
                          >
                            {isOpen ? (
                              <ChevronUp className="h-3.5 w-3.5" />
                            ) : (
                              <ChevronDown className="h-3.5 w-3.5" />
                            )}
                          </button>
                        )}
                      </div>
                    </div>

                    {(entry.cwd || entry.reason || entry.source || entry.signatureStatus || entry.installedVersion) && (
                      <div className="mt-2 space-y-0.5 rounded-lg border border-[#23262F] bg-[#121418] px-3 py-2 text-[11px] text-[#A1A9B5]">
                        {entry.cwd && (
                          <p className="truncate font-mono">
                            <span className="font-sans font-semibold text-[#7E8794]">Pasta: </span>
                            {entry.cwd}
                          </p>
                        )}
                        {entry.reason && (
                          <p>
                            <span className="font-semibold text-[#7E8794]">Motivo: </span>
                            {entry.reason}
                          </p>
                        )}
                        {entry.source && (
                          <p className="truncate">
                            <span className="font-semibold text-[#7E8794]">Origem: </span>
                            {entry.source}
                          </p>
                        )}
                        {entry.signatureStatus && (
                          <p>
                            <span className="font-semibold text-[#7E8794]">Assinatura: </span>
                            <span className={entry.signatureStatus === 'Valid' ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'}>
                              {entry.signatureStatus}
                            </span>
                            {typeof entry.sizeBytes === 'number' && entry.sizeBytes > 0
                              ? ` · ${(entry.sizeBytes / (1024 * 1024)).toFixed(2)} MB`
                              : ''}
                          </p>
                        )}
                        {entry.installedVersion && (
                          <p className="text-[#86EFAC]">
                            <span className="font-semibold">Versão confirmada: </span>
                            {entry.installedVersion}
                          </p>
                        )}
                      </div>
                    )}

                    <pre className="mt-2.5 max-h-28 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-[#23262F] bg-[#0F1012] px-3 py-2 font-mono text-[11.5px] text-[#DCE0E8]">
                      {entry.payload}
                    </pre>

                    {entry.sourceBlockedReason && (
                      <div className="mt-2 flex items-start gap-2 rounded-lg border border-[#5B2326] bg-[#211214] px-3 py-2 text-[11.5px] text-[#FCA5A5]">
                        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E53935]" />
                        <span>{entry.sourceBlockedReason}</span>
                      </div>
                    )}

                    {isOpen && (entry.output?.trim() || entry.error?.trim()) && (
                      <div className="mt-2 space-y-2 border-t border-[#23262F] pt-2.5">
                        {entry.output?.trim() && (
                          <div>
                            <p className="mb-1 text-[10.5px] font-medium uppercase tracking-wide text-[#7E8794]">
                              {t.historyOutput}
                            </p>
                            <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[#23262F] bg-[#0C0D0F] px-3 py-2 font-mono text-[11px] text-[#C8CDD6]">
                              {entry.output}
                            </pre>
                          </div>
                        )}
                        {entry.error?.trim() && (
                          <div>
                            <p className="mb-1 text-[10.5px] font-medium uppercase tracking-wide text-[#FCA5A5]">
                              {t.historyError}
                            </p>
                            <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[#4D2226] bg-[#190F11] px-3 py-2 font-mono text-[11px] text-[#FCA5A5]">
                              {entry.error}
                            </pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
