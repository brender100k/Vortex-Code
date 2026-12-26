import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileCode2,
  Folder,
  FolderOpen,
  FolderPlus,
  Package,
  Play,
  RefreshCw,
  Sparkles,
  Square,
  Terminal,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import { computeUnifiedDiff, findRunnableFiles, formatFileSize } from '../lib/devFiles';
import { getTranslations, type AppLanguage } from '../lib/i18n';
import type { DevFileChange, DevProjectInfo, DevRunState, DevRuntimeKind } from '../types/vortex';

interface DevProjectPanelProps {
  language: AppLanguage;
  project: DevProjectInfo | null;
  selectedPath: string | null;
  selectedContent: string;
  selectedLoading: boolean;
  latestChanges: Record<string, DevFileChange>;
  viewMode: 'diff' | 'code';
  zipLoading: boolean;
  runState: DevRunState;
  onChangeViewMode: (mode: 'diff' | 'code') => void;
  onSelectFile: (path: string) => void;
  onCreateProject: () => void;
  onRefreshFiles: () => void;
  onDownloadZip: () => void;
  onRequestRun: (entryFile: string, runtime: DevRuntimeKind) => void;
  onRequestInstall: (defaultRuntime: DevRuntimeKind) => void;
  onStopRun: () => void;
  onClearConsole: () => void;
  onFixRunError: () => void;
  undoCount?: number;
  onUndo?: () => void;
  onClosePanel?: () => void;
}

export const DevProjectPanel: React.FC<DevProjectPanelProps> = ({
  language,
  project,
  selectedPath,
  selectedContent,
  selectedLoading,
  latestChanges,
  viewMode,
  zipLoading,
  runState,
  onChangeViewMode,
  onSelectFile,
  onCreateProject,
  onRefreshFiles,
  onDownloadZip,
  onRequestRun,
  onRequestInstall,
  onStopRun,
  onClearConsole,
  onFixRunError,
  undoCount = 0,
  onUndo,
  onClosePanel,
}) => {
  const t = getTranslations(language);
  const [copied, setCopied] = useState(false);
  const [chosenEntry, setChosenEntry] = useState<string>('');
  const [consoleOpen, setConsoleOpen] = useState(false);
  const consoleEndRef = useRef<HTMLDivElement>(null);

  const selectedChange = selectedPath ? latestChanges[selectedPath] : undefined;

  const diffResult = useMemo(() => {
    if (!selectedChange) return null;
    return computeUnifiedDiff(selectedChange.beforeContent, selectedChange.afterContent);
  }, [selectedChange]);

  const sortedFiles = useMemo(() => {
    if (!project) return [];
    return project.files;
  }, [project]);

  const runnableFiles = useMemo(() => findRunnableFiles(sortedFiles), [sortedFiles]);

  const activeRunnable = useMemo(() => {
    if (runnableFiles.length === 0) return null;
    if (chosenEntry) {
      const exact = runnableFiles.find((r) => r.path === chosenEntry);
      if (exact) return exact;
    }
    if (selectedPath) {
      const sel = runnableFiles.find((r) => r.path === selectedPath);
      if (sel) return sel;
    }
    return runnableFiles[0];
  }, [runnableFiles, chosenEntry, selectedPath]);

  useEffect(() => {
    if (runState.status !== 'idle' || runState.logs.length > 0) {
      setConsoleOpen(true);
    }
  }, [runState.status, runState.logs.length]);

  useEffect(() => {
    if (consoleOpen) {
      consoleEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [runState.logs, consoleOpen]);

  const changedCount = Object.keys(latestChanges).length;
  const codeLines = useMemo(
    () => (selectedContent ? selectedContent.replace(/\r\n/g, '\n').split('\n') : []),
    [selectedContent]
  );

  const isRunning = runState.status === 'running';
  const showFixButton =
    runState.status === 'error' && !runState.missingRuntime && runState.logs.length > 0;
  const defaultInstallRuntime: DevRuntimeKind =
    activeRunnable?.runtime ||
    (sortedFiles.some((f) => !f.isDirectory && f.path.toLowerCase().endsWith('requirements.txt'))
      ? 'python'
      : 'node');

  const handleCopyCode = async () => {
    const textToCopy = selectedChange && viewMode === 'diff' ? selectedChange.afterContent : selectedContent;
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <aside className="flex h-full min-h-0 w-full flex-col border-l border-[#23262D] bg-[#131417]">
      {/* Panel header */}
      <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-[#23262D] px-3.5">
        <div className="flex min-w-0 items-center gap-2">
          <FolderOpen className="h-4 w-4 shrink-0 text-[#E53935]" />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">
              {project ? project.name : t.devProjectTitle}
            </p>
            {project && (
              <p className="truncate font-mono text-[10px] text-[#7E8794]" title={project.path}>
                {project.isDesktopFolder ? project.path : t.devWebMemoryNote}
              </p>
            )}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {project && (
            <>
              {undoCount > 0 && onUndo && (
                <button
                  type="button"
                  onClick={onUndo}
                  title={t.devUndoButton}
                  className="inline-flex h-7 items-center gap-1 rounded-lg border border-[#2C3039] bg-[#1B1D23] px-2 text-[11px] font-medium text-[#DCE0E8] transition-colors hover:bg-[#242730] hover:text-white whitespace-nowrap shrink-0"
                >
                  <Undo2 className="h-3 w-3" />
                  <span>{t.devUndoButton}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onRefreshFiles}
                title={t.devRefreshFiles}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[#8E96A4] transition-colors hover:bg-[#1E2026] hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={onDownloadZip}
                disabled={zipLoading || sortedFiles.every((f) => f.isDirectory)}
                className="inline-flex h-7 items-center gap-1.5 rounded-lg bg-[#E53935] px-2.5 text-[11px] font-medium text-white transition-colors hover:bg-[#DC2626] disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{t.devDownloadZip}</span>
              </button>
            </>
          )}
          {onClosePanel && (
            <button
              type="button"
              onClick={onClosePanel}
              title={t.close}
              className="flex h-7 w-7 items-center justify-center rounded-lg text-[#8E96A4] transition-colors hover:bg-[#1E2026] hover:text-white lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {!project ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 text-center">
          <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[#2B2E36] bg-[#1A1C21]">
            <FolderPlus className="h-5 w-5 text-[#E53935]" />
          </div>
          <p className="text-sm font-medium text-white">{t.devNoProjectTitle}</p>
          <p className="mt-1.5 max-w-[260px] text-xs leading-relaxed text-[#8E96A4]">
            {t.devNoProjectDesc}
          </p>
          <button
            type="button"
            onClick={onCreateProject}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#E53935] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#DC2626] whitespace-nowrap"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>{t.createProject}</span>
          </button>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          {/* Run Python / Node & Install libraries bar */}
          <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[#23262D] bg-[#16181D] px-3 py-2">
            {runnableFiles.length > 0 ? (
              <select
                value={activeRunnable?.path || ''}
                onChange={(e) => setChosenEntry(e.target.value)}
                disabled={isRunning}
                className="min-w-0 flex-1 truncate rounded-lg border border-[#2A2D36] bg-[#0F1012] px-2 py-1.5 font-mono text-[11px] text-[#E5E7EB] outline-none focus:border-[#E53935] disabled:opacity-50"
                title={activeRunnable?.path || ''}
              >
                {runnableFiles.map((item) => (
                  <option key={item.path} value={item.path}>
                    {item.path} ({item.runtime === 'python' ? 'Python' : 'Node'})
                  </option>
                ))}
              </select>
            ) : (
              <span className="min-w-0 flex-1 truncate text-[11px] text-[#7E8794]">
                {t.devNoRunnableFiles}
              </span>
            )}

            {isRunning ? (
              <button
                type="button"
                onClick={onStopRun}
                className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg bg-[#E53935] px-2.5 text-[11px] font-medium text-white transition-colors hover:bg-[#DC2626] whitespace-nowrap"
              >
                <Square className="h-3 w-3 fill-current" />
                <span>{t.stop}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  if (activeRunnable) onRequestRun(activeRunnable.path, activeRunnable.runtime);
                }}
                disabled={!activeRunnable}
                className="inline-flex h-7 shrink-0 items-center gap-1.5 rounded-lg bg-[#1F7A4D] px-2.5 text-[11px] font-medium text-white transition-colors hover:bg-[#238A57] disabled:opacity-40 whitespace-nowrap"
              >
                <Play className="h-3 w-3 fill-current" />
                <span>{t.devRunButton}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onRequestInstall(defaultInstallRuntime)}
              disabled={isRunning}
              title={t.devInstallLibsButton}
              className="inline-flex h-7 shrink-0 items-center gap-1 rounded-lg border border-[#2C3039] bg-[#1B1D23] px-2 text-[11px] font-medium text-[#D0D5DD] transition-colors hover:bg-[#242730] hover:text-white disabled:opacity-40 whitespace-nowrap"
            >
              <Package className="h-3 w-3" />
              <span>{t.devInstallLibsButton}</span>
            </button>

            <button
              type="button"
              onClick={() => setConsoleOpen((v) => !v)}
              title={t.devConsoleTitle}
              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                consoleOpen
                  ? 'border-[#3B3F4A] bg-[#242730] text-white'
                  : 'border-[#262932] bg-[#17191E] text-[#8E96A4] hover:text-white'
              }`}
            >
              <Terminal className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* File tree section */}
          <div className="flex max-h-[34%] min-h-[110px] shrink-0 flex-col border-b border-[#23262D]">
            <div className="flex items-center justify-between px-3.5 py-2">
              <span className="text-[11px] font-medium text-[#8C94A0]">
                {t.devFilesHeader}
                <span className="ml-1.5 tabular-nums text-[#656D7A]">
                  {sortedFiles.filter((f) => !f.isDirectory).length}
                </span>
                {changedCount > 0 && (
                  <span className="ml-2 text-[#FCA5A5] tabular-nums">
                    · {changedCount} {t.devModifiedShort}
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={onCreateProject}
                className="text-[11px] font-medium text-[#9AA2AE] transition-colors hover:text-white whitespace-nowrap"
              >
                {t.devChangeFolder}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-2 pb-2">
              {sortedFiles.length === 0 ? (
                <p className="px-2 py-4 text-center text-xs text-[#6C7482]">{t.devEmptyFolder}</p>
              ) : (
                <div className="space-y-0.5">
                  {sortedFiles.map((entry) => {
                    const depth = entry.path.split('/').length - 1;
                    const name = entry.path.split('/').pop() || entry.path;
                    const change = latestChanges[entry.path];
                    const isSelected = selectedPath === entry.path;

                    if (entry.isDirectory) {
                      return (
                        <div
                          key={`dir:${entry.path}`}
                          className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[11.5px] text-[#7E8794]"
                          style={{ paddingLeft: `${8 + depth * 12}px` }}
                        >
                          <Folder className="h-3.5 w-3.5 shrink-0 text-[#656D7A]" />
                          <span className="truncate">{name}</span>
                        </div>
                      );
                    }

                    return (
                      <button
                        key={entry.path}
                        type="button"
                        onClick={() => onSelectFile(entry.path)}
                        className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[11.5px] transition-colors ${
                          isSelected
                            ? 'bg-[#22252C] text-white'
                            : 'text-[#B5BCC8] hover:bg-[#1A1C21] hover:text-white'
                        }`}
                        style={{ paddingLeft: `${8 + depth * 12}px` }}
                      >
                        <span className="flex min-w-0 items-center gap-1.5">
                          <FileCode2
                            className={`h-3.5 w-3.5 shrink-0 ${
                              change?.action === 'create'
                                ? 'text-[#4ADE80]'
                                : change?.action === 'edit'
                                  ? 'text-[#FCD34D]'
                                  : change?.action === 'delete'
                                    ? 'text-[#F87171]'
                                    : 'text-[#6C7482]'
                            }`}
                          />
                          <span className="truncate font-mono">{name}</span>
                        </span>
                        <span className="shrink-0 font-mono text-[10px] tabular-nums">
                          {change ? (
                            <span className="flex items-center gap-1">
                              {change.addedLines > 0 && (
                                <span className="text-[#4ADE80]">+{change.addedLines}</span>
                              )}
                              {change.removedLines > 0 && (
                                <span className="text-[#F87171]">-{change.removedLines}</span>
                              )}
                              {change.addedLines === 0 && change.removedLines === 0 && (
                                <span className="text-[#7E8794]">
                                  {change.action === 'create' ? 'N' : change.action === 'edit' ? 'M' : 'D'}
                                </span>
                              )}
                            </span>
                          ) : (
                            <span className="text-[#656D7A]">{formatFileSize(entry.size)}</span>
                          )}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Code & Diff viewer section */}
          <div className="flex min-h-0 flex-1 flex-col bg-[#0F1012]">
            {!selectedPath ? (
              <div className="flex flex-1 items-center justify-center px-6 text-center text-xs text-[#6C7482]">
                {t.devSelectFileHint}
              </div>
            ) : (
              <>
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#20232A] bg-[#141518] px-3 py-2">
                  <span className="truncate font-mono text-[11px] text-[#DCE0E8]" title={selectedPath}>
                    {selectedPath}
                  </span>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {selectedChange && (
                      <div className="flex items-center rounded-md border border-[#272A32] bg-[#0F1012] p-0.5">
                        <button
                          type="button"
                          onClick={() => onChangeViewMode('diff')}
                          className={`rounded px-2 py-0.5 text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                            viewMode === 'diff'
                              ? 'bg-[#22252C] text-white'
                              : 'text-[#8C94A0] hover:text-white'
                          }`}
                        >
                          {t.devDiffTab}
                        </button>
                        <button
                          type="button"
                          onClick={() => onChangeViewMode('code')}
                          className={`rounded px-2 py-0.5 text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                            viewMode === 'code'
                              ? 'bg-[#22252C] text-white'
                              : 'text-[#8C94A0] hover:text-white'
                          }`}
                        >
                          {t.devCodeTab}
                        </button>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleCopyCode()}
                      title={t.copy}
                      className="flex h-6 w-6 items-center justify-center rounded text-[#8E96A4] transition-colors hover:bg-[#22252C] hover:text-white"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-[#4ADE80]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {selectedChange?.error ? (
                  <div className="m-3 rounded-lg border border-[#5B2326] bg-[#211214] p-3 text-xs text-[#FCA5A5]">
                    {selectedChange.error}
                  </div>
                ) : selectedLoading ? (
                  <div className="flex flex-1 items-center justify-center text-xs text-[#7E8794]">
                    {t.thinking}
                  </div>
                ) : selectedChange && viewMode === 'diff' && diffResult ? (
                  <div className="flex-1 overflow-auto font-mono text-[11.5px] leading-5">
                    <div className="flex items-center gap-3 border-b border-[#1D2027] bg-[#121317] px-3 py-1.5 text-[10.5px] tabular-nums">
                      <span className="text-[#8E96A4]">
                        {selectedChange.action === 'create'
                          ? t.devCreatedLabel
                          : selectedChange.action === 'delete'
                            ? t.devDeletedLabel
                            : t.devEditedLabel}
                      </span>
                      <span className="text-[#4ADE80]">+{diffResult.added}</span>
                      <span className="text-[#F87171]">-{diffResult.removed}</span>
                    </div>
                    <table className="w-full border-collapse">
                      <tbody>
                        {diffResult.lines.map((line, idx) => (
                          <tr
                            key={idx}
                            className={
                              line.type === 'add'
                                ? 'bg-[#0C2617]/75 text-[#B6F2CC]'
                                : line.type === 'remove'
                                  ? 'bg-[#2C1215]/80 text-[#FCA5A5]'
                                  : 'text-[#C8CDD6]'
                            }
                          >
                            <td className="w-9 select-none pr-2 text-right text-[10px] tabular-nums text-[#555C68]">
                              {line.oldLine ?? ''}
                            </td>
                            <td className="w-9 select-none pr-2 text-right text-[10px] tabular-nums text-[#555C68]">
                              {line.newLine ?? ''}
                            </td>
                            <td className="w-4 select-none text-center text-[11px] opacity-80">
                              {line.type === 'add' ? '+' : line.type === 'remove' ? '-' : ' '}
                            </td>
                            <td className="whitespace-pre pr-4">{line.text || ' '}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="flex-1 overflow-auto font-mono text-[11.5px] leading-5">
                    <table className="w-full border-collapse">
                      <tbody>
                        {codeLines.map((line, idx) => (
                          <tr key={idx} className="text-[#D4D8E0] hover:bg-[#16181D]">
                            <td className="w-10 select-none pr-3 text-right text-[10px] tabular-nums text-[#555C68]">
                              {idx + 1}
                            </td>
                            <td className="whitespace-pre pr-4">{line || ' '}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Console output & error pane */}
          {consoleOpen && (
            <div className="flex h-[210px] shrink-0 flex-col border-t border-[#23262D] bg-[#0B0C0E]">
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#1E2027] bg-[#131418] px-3 py-1.5">
                <div className="flex min-w-0 items-center gap-2">
                  <Terminal className="h-3.5 w-3.5 shrink-0 text-[#8E96A4]" />
                  <span className="text-[11px] font-medium text-white">{t.devConsoleTitle}</span>
                  {runState.status === 'running' && (
                    <span className="truncate text-[10.5px] text-[#FCD34D]">
                      {t.devConsoleRunning}
                    </span>
                  )}
                  {runState.status === 'success' && (
                    <span className="truncate text-[10.5px] text-[#4ADE80]">
                      {t.devConsoleSucceeded(runState.exitCode ?? 0)}
                    </span>
                  )}
                  {runState.status === 'error' && (
                    <span className="truncate text-[10.5px] text-[#FCA5A5]">
                      {t.devConsoleFailed(runState.exitCode)}
                    </span>
                  )}
                  {runState.status === 'stopped' && (
                    <span className="truncate text-[10.5px] text-[#FDBA74]">
                      {t.devConsoleStopped}
                    </span>
                  )}
                  {runState.durationMs !== null && runState.status !== 'running' && (
                    <span className="text-[10px] tabular-nums text-[#656D7A]">
                      {(runState.durationMs / 1000).toFixed(1)}s
                    </span>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  {isRunning && (
                    <button
                      type="button"
                      onClick={onStopRun}
                      className="inline-flex h-6 items-center gap-1 rounded bg-[#E53935] px-2 text-[10.5px] font-medium text-white hover:bg-[#DC2626]"
                    >
                      <Square className="h-2.5 w-2.5 fill-current" />
                      <span>{t.stop}</span>
                    </button>
                  )}
                  {showFixButton && (
                    <button
                      type="button"
                      onClick={onFixRunError}
                      className="inline-flex h-6 items-center gap-1 rounded bg-[#E53935]/20 px-2 text-[10.5px] font-medium text-[#FCA5A5] transition-colors hover:bg-[#E53935]/30"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>{t.devFixWithAi}</span>
                    </button>
                  )}
                  {runState.logs.length > 0 && !isRunning && (
                    <button
                      type="button"
                      onClick={onClearConsole}
                      title={t.clear}
                      className="flex h-6 w-6 items-center justify-center rounded text-[#8E96A4] hover:bg-[#22252C] hover:text-white"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setConsoleOpen(false)}
                    title={t.close}
                    className="flex h-6 w-6 items-center justify-center rounded text-[#8E96A4] hover:bg-[#22252C] hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {runState.commandDisplay && (
                <div className="shrink-0 truncate border-b border-[#181A20] bg-[#0F1013] px-3 py-1 font-mono text-[10.5px] text-[#7E8794]">
                  $ {runState.commandDisplay}
                </div>
              )}

              <div className="flex-1 overflow-auto p-3 font-mono text-[11px] leading-[1.45]">
                {runState.logs.length === 0 ? (
                  <p className="text-[#5C6470]">{t.devConsoleEmpty}</p>
                ) : (
                  <div className="whitespace-pre-wrap break-words">
                    {runState.logs.map((entry, idx) => (
                      <span
                        key={idx}
                        className={
                          entry.type === 'stderr'
                            ? 'text-[#FCA5A5]'
                            : entry.type === 'meta'
                              ? 'text-[#7E8794]'
                              : 'text-[#DCE0E8]'
                        }
                      >
                        {entry.text}
                      </span>
                    ))}
                    <div ref={consoleEndRef} />
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
