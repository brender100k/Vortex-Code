import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ExternalLink,
  FolderOpen,
  Package,
  Play,
  RefreshCw,
  Terminal,
  X,
} from 'lucide-react';
import { parseSafePackageList } from '../lib/devFiles';
import { getTranslations, type AppLanguage } from '../lib/i18n';
import type { DevRunPlan, DevRuntimeKind } from '../types/vortex';

interface ConfirmRunModalProps {
  plan: DevRunPlan | null;
  language: AppLanguage;
  onCancel: () => void;
  onConfirm: (confirmationId: string) => void;
}

export const ConfirmRunModal: React.FC<ConfirmRunModalProps> = ({
  plan,
  language,
  onCancel,
  onConfirm,
}) => {
  const t = getTranslations(language);
  if (!plan || !plan.confirmationId) return null;

  const isInstall = plan.mode === 'install';
  const runtimeLabel = plan.runtime === 'python' ? 'Python' : 'Node.js';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#2A2D36] bg-[#15161A] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E53935]/15 text-[#FCA5A5]">
              {isInstall ? <Package className="h-4 w-4" /> : <Terminal className="h-4 w-4" />}
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">
                {isInstall ? t.devConfirmInstallTitle : t.devConfirmRunTitle}
              </h3>
              <p className="text-[11px] text-[#8E96A4]">{runtimeLabel}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#8E96A4] hover:bg-[#22252C] hover:text-white"
            aria-label={t.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-3 text-xs leading-relaxed text-[#B5BCC8]">{t.devConfirmRunDesc}</p>

        <div className="mt-3 space-y-2.5">
          <div>
            <p className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-[#8C94A0]">
              <FolderOpen className="h-3.5 w-3.5" />
              <span>{t.devConfirmRunFolder}</span>
            </p>
            <div className="rounded-lg border border-[#252830] bg-[#0F1012] px-3 py-2 font-mono text-[11.5px] text-[#A8B0BC] break-all">
              {plan.cwd}
            </div>
          </div>

          <div>
            <p className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-[#8C94A0]">
              <Terminal className="h-3.5 w-3.5" />
              <span>{t.devConfirmRunCommand}</span>
            </p>
            <div className="rounded-lg border border-[#3A2225] bg-[#161011] px-3 py-2.5 font-mono text-xs text-[#FDE2E2] break-all">
              {plan.commandDisplay}
            </div>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[#2C3039] bg-[#1B1D23] px-3.5 py-2 text-xs font-medium text-[#D0D5DD] transition-colors hover:bg-[#242730] hover:text-white"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={() => onConfirm(plan.confirmationId!)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#E53935] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#DC2626]"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            <span>{t.devConfirmRunAction}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

interface InstallPackagesModalProps {
  open: boolean;
  defaultRuntime: DevRuntimeKind;
  hasRequirementsTxt: boolean;
  hasPackageJson: boolean;
  language: AppLanguage;
  onCancel: () => void;
  onReviewCommand: (runtime: DevRuntimeKind, packages: string[]) => void;
}

export const InstallPackagesModal: React.FC<InstallPackagesModalProps> = ({
  open,
  defaultRuntime,
  hasRequirementsTxt,
  hasPackageJson,
  language,
  onCancel,
  onReviewCommand,
}) => {
  const t = getTranslations(language);
  const [runtime, setRuntime] = useState<DevRuntimeKind>(defaultRuntime);
  const [rawPackages, setRawPackages] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (open) {
      setRuntime(defaultRuntime);
      setRawPackages('');
      setErrorMsg('');
    }
  }, [open, defaultRuntime]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const { valid, invalid } = parseSafePackageList(rawPackages);
    if (invalid.length > 0) {
      setErrorMsg(t.devInstallInvalidPkg(invalid.join(', ')));
      return;
    }
    setErrorMsg('');
    onReviewCommand(runtime, valid);
  };

  const hintText =
    runtime === 'python'
      ? hasRequirementsTxt
        ? t.devInstallHintReq
        : 'Ex.: requests, flask, pandas'
      : hasPackageJson
        ? t.devInstallHintPkg
        : 'Ex.: express, axios, dotenv';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-md rounded-2xl border border-[#2A2D36] bg-[#15161A] p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#20232B] text-white">
              <Package className="h-4 w-4 text-[#E53935]" />
            </div>
            <h3 className="text-sm font-semibold text-white">{t.devInstallModalTitle}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#8E96A4] hover:bg-[#22252C] hover:text-white"
            aria-label={t.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-[#9AA2AE]">{t.devInstallModalDesc}</p>

        <div className="mt-4">
          <label className="mb-1.5 block text-[11px] font-medium text-[#A8B0BC]">
            {t.devInstallRuntimeLabel}
          </label>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[#252830] bg-[#0F1012] p-1">
            {(['python', 'node'] as DevRuntimeKind[]).map((rt) => (
              <button
                key={rt}
                type="button"
                onClick={() => {
                  setRuntime(rt);
                  setErrorMsg('');
                }}
                className={`rounded-lg py-1.5 text-xs font-medium transition-colors ${
                  runtime === rt ? 'bg-[#22252C] text-white' : 'text-[#8C94A0] hover:text-white'
                }`}
              >
                {rt === 'python' ? 'Python (pip)' : 'Node.js (npm)'}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3.5">
          <label className="mb-1.5 block text-[11px] font-medium text-[#A8B0BC]">
            {t.devInstallPackagesLabel}
          </label>
          <input
            type="text"
            value={rawPackages}
            onChange={(e) => {
              setRawPackages(e.target.value);
              if (errorMsg) setErrorMsg('');
            }}
            placeholder={t.devInstallPackagesPlaceholder}
            className="w-full rounded-xl border border-[#2A2D36] bg-[#0F1012] px-3 py-2 font-mono text-xs text-white placeholder-[#5C6470] outline-none focus:border-[#E53935]"
            autoFocus
          />
          <p className="mt-1.5 text-[11px] text-[#7E8794]">{hintText}</p>
          {errorMsg && <p className="mt-1.5 text-[11px] text-[#FCA5A5]">{errorMsg}</p>}
        </div>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[#2C3039] bg-[#1B1D23] px-3.5 py-2 text-xs font-medium text-[#D0D5DD] hover:bg-[#242730] hover:text-white"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[#E53935] px-4 py-2 text-xs font-medium text-white hover:bg-[#DC2626]"
          >
            {t.devInstallReviewBtn}
          </button>
        </div>
      </form>
    </div>
  );
};

interface MissingRuntimeModalProps {
  runtime: DevRuntimeKind | null;
  language: AppLanguage;
  checking: boolean;
  onClose: () => void;
  onCheckAgain: () => void;
  onOpenDownload: (url: string) => void;
  onInstallNode?: () => void;
}

export const MissingRuntimeModal: React.FC<MissingRuntimeModalProps> = ({
  runtime,
  language,
  checking,
  onClose,
  onCheckAgain,
  onOpenDownload,
  onInstallNode,
}) => {
  const t = getTranslations(language);
  if (!runtime) return null;

  const isPython = runtime === 'python';
  const name = isPython ? 'Python' : 'Node.js';
  const steps = isPython ? t.devMissingPythonSteps : t.devMissingNodeSteps;
  const downloadUrl = isPython ? 'https://www.python.org/downloads/' : 'https://nodejs.org/';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#3B2628] bg-[#15161A] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E53935]/15 text-[#FCA5A5]">
              <AlertTriangle className="h-4 w-4" />
            </div>
            <h3 className="text-sm font-semibold text-white">{t.devMissingTitle(name)}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[#8E96A4] hover:bg-[#22252C] hover:text-white"
            aria-label={t.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ol className="mt-4 space-y-2 pl-5 text-xs leading-relaxed text-[#C8CDD6] list-decimal">
          {steps.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ol>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          {!isPython && onInstallNode && (
            <button
              type="button"
              onClick={onInstallNode}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#E53935] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#DC2626]"
            >
              <span>{t.devInstallNodeBtn}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onOpenDownload(downloadUrl)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2C3039] bg-[#1B1D23] px-3 py-2 text-xs font-medium text-white hover:bg-[#242730]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            <span>{t.devMissingDownloadLabel}</span>
          </button>
          <button
            type="button"
            onClick={onCheckAgain}
            disabled={checking}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium text-white disabled:opacity-50 ${
              !isPython && onInstallNode
                ? 'border border-[#2C3039] bg-[#1B1D23] hover:bg-[#242730]'
                : 'bg-[#E53935] hover:bg-[#DC2626]'
            }`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checking ? 'animate-spin' : ''}`} />
            <span>{t.devMissingCheckAgain}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
