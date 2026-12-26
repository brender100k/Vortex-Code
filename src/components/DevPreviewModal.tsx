import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  Images,
  Loader2,
  Monitor,
  MousePointerClick,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import { formatCompileErrorPt } from '../lib/devFiles';
import { getTranslations, type AppLanguage } from '../lib/i18n';
import type { DevPreviewServerStatus } from '../types/vortex';

interface DevPreviewModalProps {
  open: boolean;
  projectName: string;
  html: string;
  compiling: boolean;
  compileError: string;
  zipLoading: boolean;
  language: AppLanguage;
  isDesktopApp?: boolean;
  missingNode?: boolean;
  unknownPackages?: string[];
  desktopScreenshot?: string;
  mobileScreenshot?: string;
  previewServerStatus?: DevPreviewServerStatus;
  previewServerLoading?: boolean;
  onClose: () => void;
  onRecompile: () => void;
  onFixError: (errorMessage: string) => void;
  onDownloadZip: () => void;
  onStartPreviewServer?: () => void;
  onStopPreviewServer?: () => void;
  onInstallNode?: () => void;
  onConfirmUnknownPackages?: () => void;
}

export const DevPreviewModal: React.FC<DevPreviewModalProps> = ({
  open,
  projectName,
  html,
  compiling,
  compileError,
  zipLoading,
  language,
  isDesktopApp = false,
  missingNode = false,
  unknownPackages = [],
  desktopScreenshot = '',
  mobileScreenshot = '',
  previewServerStatus,
  previewServerLoading = false,
  onClose,
  onRecompile,
  onFixError,
  onDownloadZip,
  onStartPreviewServer,
  onStopPreviewServer,
  onInstallNode,
  onConfirmUnknownPackages,
}) => {
  const t = getTranslations(language);
  const [viewport, setViewport] = useState<'desktop' | 'mobile' | 'screenshots'>('desktop');
  const [runtimeError, setRuntimeError] = useState('');
  const [auditing, setAuditing] = useState(false);
  const [auditReport, setAuditReport] = useState<{
    testedButtons: number;
    testedLinks: number;
    brokenLinks: string[];
    brokenImages: string[];
    consoleErrors: string[];
    overflow: boolean;
    whiteScreen: boolean;
  } | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  const hasScreenshots = Boolean(desktopScreenshot || mobileScreenshot);

  useEffect(() => {
    setRuntimeError('');
    setAuditReport(null);
    setAuditing(false);
  }, [html, open]);

  useEffect(() => {
    if (!hasScreenshots && viewport === 'screenshots') {
      setViewport('desktop');
    }
  }, [hasScreenshots, viewport]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onMessage = (e: MessageEvent) => {
      if (!iframeRef.current || e.source !== iframeRef.current.contentWindow) return;
      const data = e.data;
      if (
        data &&
        typeof data === 'object' &&
        data.type === 'vortex-preview-error' &&
        typeof data.message === 'string' &&
        data.message.trim()
      ) {
        setRuntimeError(formatCompileErrorPt(data.message));
      } else if (data && typeof data === 'object' && data.type === 'vortex-preview-audit-result') {
        setAuditing(false);
        setAuditReport({
          testedButtons: Number(data.testedButtons || 0),
          testedLinks: Number(data.testedLinks || 0),
          brokenLinks: Array.isArray(data.brokenLinks) ? data.brokenLinks : [],
          brokenImages: Array.isArray(data.brokenImages) ? data.brokenImages : [],
          consoleErrors: Array.isArray(data.consoleErrors) ? data.consoleErrors : [],
          overflow: Boolean(data.overflow),
          whiteScreen: Boolean(data.whiteScreen),
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('message', onMessage);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('message', onMessage);
    };
  }, [open, onClose]);

  if (!open) return null;

  const activeError = compileError || runtimeError;
  const serverRunning = Boolean(previewServerStatus?.running && previewServerStatus?.url);

  const handleRunInteractiveAudit = () => {
    if (!iframeRef.current?.contentWindow || compiling || compileError || viewport === 'screenshots') return;
    setAuditing(true);
    try {
      iframeRef.current.contentWindow.postMessage({ type: 'vortex-preview-audit-request' }, '*');
      window.setTimeout(() => setAuditing(false), 3000);
    } catch {
      setAuditing(false);
    }
  };

  const auditIssueCount = auditReport
    ? auditReport.brokenLinks.length +
      auditReport.brokenImages.length +
      auditReport.consoleErrors.length +
      (auditReport.overflow ? 1 : 0) +
      (auditReport.whiteScreen ? 1 : 0)
    : 0;

  const buildAuditFixSummary = () => {
    if (!auditReport) return '';
    const items: string[] = [];
    if (auditReport.whiteScreen) items.push('Tela branca detectada.');
    if (auditReport.overflow) items.push('Rolagem horizontal indesejada detectada.');
    for (const e of auditReport.consoleErrors) items.push(`Erro no console: ${e}`);
    for (const l of auditReport.brokenLinks) items.push(`Link/botão com problema: ${l}`);
    for (const img of auditReport.brokenImages) items.push(`Imagem quebrada: ${img}`);
    return items.join('\n');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0B0C0E]/95 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      {/* Top toolbar */}
      <div className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#23262D] bg-[#121317] px-4 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#E53935]/15 text-[#FCA5A5]">
            <Monitor className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-white">{projectName}</h2>
            <p className="flex items-center gap-1 text-[10.5px] text-[#7E8794]">
              <ShieldCheck className="h-3 w-3 shrink-0 text-[#4ADE80]" />
              <span className="truncate">
                {serverRunning
                  ? t.devServerActive(previewServerStatus!.url)
                  : t.devPreviewIsolatedLabel}
              </span>
            </p>
          </div>
        </div>

        {/* Viewport toggle: Desktop / Mobile / Screenshots */}
        <div className="hidden items-center rounded-lg border border-[#2A2D36] bg-[#0F1012] p-0.5 sm:flex">
          <button
            type="button"
            onClick={() => setViewport('desktop')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              viewport === 'desktop'
                ? 'bg-[#23262F] text-white'
                : 'text-[#8C94A0] hover:text-white'
            }`}
          >
            <Monitor className="h-3.5 w-3.5" />
            <span>{t.devPreviewDesktop}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewport('mobile')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
              viewport === 'mobile'
                ? 'bg-[#23262F] text-white'
                : 'text-[#8C94A0] hover:text-white'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>{t.devPreviewMobile}</span>
          </button>
          {hasScreenshots && (
            <button
              type="button"
              onClick={() => setViewport('screenshots')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                viewport === 'screenshots'
                  ? 'bg-[#23262F] text-white'
                  : 'text-[#8C94A0] hover:text-white'
              }`}
            >
              <Images className="h-3.5 w-3.5" />
              <span>{t.devPreviewScreenshotsTab}</span>
            </button>
          )}
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          {isDesktopApp && onStartPreviewServer && !compileError && !compiling && (
            serverRunning && onStopPreviewServer ? (
              <button
                type="button"
                onClick={onStopPreviewServer}
                disabled={previewServerLoading}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#7F1D1D] bg-[#2D1416] px-3 text-xs font-medium text-[#FCA5A5] transition-colors hover:bg-[#3F1A1D] disabled:opacity-40 whitespace-nowrap"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>{t.devStopServer}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onStartPreviewServer}
                disabled={previewServerLoading}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#E53935] px-3 text-xs font-medium text-white transition-colors hover:bg-[#DC2626] disabled:opacity-40 whitespace-nowrap"
              >
                {previewServerLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <ExternalLink className="h-3.5 w-3.5" />
                )}
                <span>{t.devOpenInBrowser}</span>
              </button>
            )
          )}
          {!compileError && !compiling && html && viewport !== 'screenshots' && (
            <button
              type="button"
              onClick={handleRunInteractiveAudit}
              disabled={auditing}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#2A2D36] bg-[#181A20] px-2.5 text-xs font-medium text-[#D0D5DD] transition-colors hover:bg-[#22252E] hover:text-white disabled:opacity-40 whitespace-nowrap"
            >
              {auditing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <MousePointerClick className="h-3.5 w-3.5" />
              )}
              <span className="hidden md:inline">{t.devTestButtonsBtn}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onRecompile}
            disabled={compiling}
            title={t.devPreviewRebuild}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#2A2D36] bg-[#181A20] text-[#B5BCC8] transition-colors hover:bg-[#22252E] hover:text-white disabled:opacity-40"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${compiling ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onDownloadZip}
            disabled={zipLoading}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#2A2D36] bg-[#181A20] px-3 text-xs font-medium text-white transition-colors hover:bg-[#22252E] disabled:opacity-40 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t.devDownloadCodeZip}</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-[#9AA2AE] transition-colors hover:bg-[#22252E] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Runtime error strip (when page loaded but threw a JS error) */}
      {!compileError && runtimeError && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#5B2326] bg-[#211214] px-4 py-2 text-xs text-[#FCA5A5]">
          <span className="flex min-w-0 items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="truncate">{runtimeError}</span>
          </span>
          <button
            type="button"
            onClick={() => onFixError(runtimeError)}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#E53935] px-3 py-1 text-xs font-medium text-white hover:bg-[#DC2626]"
          >
            <Sparkles className="h-3.5 w-3.5" />
            <span>{t.devFixButton}</span>
          </button>
        </div>
      )}

      {/* Interactive audit report strip */}
      {!compileError && auditReport && (
        <div
          className={`flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2 text-xs ${
            auditIssueCount > 0
              ? 'border-[#5B4523] bg-[#211A12] text-[#FDE68A]'
              : 'border-[#1E3A28] bg-[#111D15] text-[#BBF7D0]'
          }`}
        >
          <span className="flex min-w-0 items-center gap-2">
            {auditIssueCount > 0 ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-[#FBBF24]" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#4ADE80]" />
            )}
            <span className="truncate">
              {auditIssueCount > 0
                ? `${t.devAuditIssues(auditIssueCount)} (${auditReport.testedButtons}b/${auditReport.testedLinks}l)`
                : t.devAuditOk(auditReport.testedButtons, auditReport.testedLinks)}
            </span>
          </span>
          {auditIssueCount > 0 && (
            <button
              type="button"
              onClick={() => onFixError(buildAuditFixSummary())}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#E53935] px-3 py-1 text-xs font-medium text-white hover:bg-[#DC2626]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{t.devFixButton}</span>
            </button>
          )}
        </div>
      )}

      {/* Main isolated preview surface */}
      <div className="flex min-h-0 flex-1 items-center justify-center overflow-auto bg-[#0D0E11] p-3 sm:p-5">
        {compiling ? (
          <div className="flex flex-col items-center gap-3 text-center">
            <Loader2 className="h-7 w-7 animate-spin text-[#E53935]" />
            <p className="text-sm font-medium text-white">{t.devPreviewCompiling}</p>
          </div>
        ) : compileError ? (
          <div className="w-full max-w-lg rounded-2xl border border-[#5B2326] bg-[#1A1113] p-6 text-center shadow-2xl">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#E53935]/15 text-[#FCA5A5]">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <h3 className="text-sm font-semibold text-white">{t.devCompileErrorTitle}</h3>
            <p className="mt-2 rounded-lg border border-[#3E1E21] bg-[#120B0C] px-3 py-2.5 text-left text-xs leading-relaxed text-[#FCA5A5]">
              {activeError}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {missingNode && onInstallNode ? (
                <button
                  type="button"
                  onClick={onInstallNode}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#E53935] px-4 py-2 text-xs font-medium text-white hover:bg-[#DC2626]"
                >
                  <span>{t.devInstallNodeBtn}</span>
                </button>
              ) : unknownPackages.length > 0 && onConfirmUnknownPackages ? (
                <button
                  type="button"
                  onClick={onConfirmUnknownPackages}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#E53935] px-4 py-2 text-xs font-medium text-white hover:bg-[#DC2626]"
                >
                  <PackageCheck className="h-3.5 w-3.5" />
                  <span>{t.devConfirmPackagesBtn}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onFixError(compileError)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#E53935] px-4 py-2 text-xs font-medium text-white hover:bg-[#DC2626]"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{t.devFixButton}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onRecompile}
                className="rounded-lg border border-[#2C3039] bg-[#1B1D23] px-3.5 py-2 text-xs font-medium text-[#D0D5DD] hover:bg-[#242730] hover:text-white"
              >
                {t.devPreviewRebuild}
              </button>
            </div>
          </div>
        ) : viewport === 'screenshots' && hasScreenshots ? (
          <div className="grid w-full max-w-5xl grid-cols-1 gap-5 lg:grid-cols-[1.5fr_0.9fr]">
            {desktopScreenshot && (
              <div className="rounded-2xl border border-[#23262D] bg-[#14161B] p-3 shadow-xl">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[#C8CDD6]">
                  <Monitor className="h-3.5 w-3.5 text-[#4ADE80]" />
                  <span>{t.devPreviewDesktop} (1280×800)</span>
                </p>
                <img
                  src={desktopScreenshot}
                  alt={t.devPreviewDesktop}
                  className="w-full rounded-xl border border-[#2A2D36] bg-white object-cover"
                />
              </div>
            )}
            {mobileScreenshot && (
              <div className="rounded-2xl border border-[#23262D] bg-[#14161B] p-3 shadow-xl">
                <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-[#C8CDD6]">
                  <Smartphone className="h-3.5 w-3.5 text-[#4ADE80]" />
                  <span>{t.devPreviewMobile} (390×844)</span>
                </p>
                <img
                  src={mobileScreenshot}
                  alt={t.devPreviewMobile}
                  className="mx-auto max-h-[540px] rounded-2xl border-4 border-[#2A2D36] bg-white object-contain"
                />
              </div>
            )}
          </div>
        ) : (
          <div
            className={`relative h-full overflow-hidden bg-white shadow-2xl transition-all duration-200 ${
              viewport === 'mobile'
                ? 'w-[390px] max-w-full rounded-[28px] border-[6px] border-[#252832]'
                : 'w-full rounded-xl border border-[#23262D]'
            }`}
          >
            {/*
              Strictly isolated opaque-origin sandbox:
              - allow-same-origin is intentionally omitted so the preview has ZERO access
                to Electron IPC, window.parent.vortexDesktop, localStorage, or auth tokens.
            */}
            <iframe
              ref={iframeRef}
              title={projectName}
              srcDoc={html}
              sandbox="allow-scripts allow-forms allow-modals"
              referrerPolicy="no-referrer"
              className="h-full w-full border-0 bg-white"
            />
          </div>
        )}
      </div>
    </div>
  );
};
