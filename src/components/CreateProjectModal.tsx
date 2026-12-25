import React, { useEffect, useState } from 'react';
import { FolderPlus, X } from 'lucide-react';
import { getTranslations, type AppLanguage } from '../lib/i18n';

interface CreateProjectModalProps {
  open: boolean;
  language: AppLanguage;
  onCancel: () => void;
  onCreate: (name: string) => void;
}

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({
  open,
  language,
  onCancel,
  onCreate,
}) => {
  const t = getTranslations(language);
  const [name, setName] = useState('meu-projeto');

  useEffect(() => {
    if (open) setName('meu-projeto');
  }, [open]);

  if (!open) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name
      .trim()
      .replace(/[<>:"/\\|?*]+/g, '-')
      .replace(/^\.+|\.+$/g, '')
      .slice(0, 80);
    onCreate(cleaned || 'vortex-project');
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-project-title"
    >
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl border border-[#2B2E36] bg-[#15161A] p-5 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E53935]/15 text-[#FCA5A5]">
              <FolderPlus className="h-4 w-4" />
            </div>
            <h2 id="create-project-title" className="text-sm font-semibold text-white">
              {t.createProject}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg p-1 text-[#7E8794] hover:bg-[#22252C] hover:text-white"
            aria-label={t.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-[#8E96A4]">{t.devWebModalDesc}</p>

        <label className="mt-4 block">
          <span className="text-[11px] font-medium text-[#A2AAB7]">{t.devProjectNameLabel}</span>
          <input
            type="text"
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="meu-site"
            className="mt-1.5 w-full rounded-xl border border-[#2B2E36] bg-[#0F1012] px-3 py-2 text-sm text-white placeholder-[#5D6472] focus:border-[#E53935] focus:outline-none"
          />
        </label>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[#2B2E36] bg-[#1B1D22] px-3.5 py-2 text-xs font-medium text-[#DCE0E8] transition-colors hover:bg-[#252830]"
          >
            {t.cancel}
          </button>
          <button
            type="submit"
            className="rounded-lg bg-[#E53935] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#DC2626]"
          >
            {t.createProject}
          </button>
        </div>
      </form>
    </div>
  );
};
