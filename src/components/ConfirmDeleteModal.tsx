import React from 'react';
import { Trash2, X } from 'lucide-react';
import { getTranslations, type AppLanguage } from '../lib/i18n';

interface ConfirmDeleteModalProps {
  open: boolean;
  title: string;
  language: AppLanguage;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ConfirmDeleteModal: React.FC<ConfirmDeleteModalProps> = ({
  open,
  title,
  language,
  onCancel,
  onConfirm,
}) => {
  if (!open) return null;
  const t = getTranslations(language);

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-title"
    >
      <div className="w-full max-w-sm rounded-2xl border border-[#2B2E36] bg-[#15161A] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E53935]/15 text-[#FCA5A5]">
              <Trash2 className="h-4 w-4" />
            </div>
            <h2 id="confirm-delete-title" className="text-sm font-semibold text-white">
              {t.convDeleteConfirmTitle}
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

        <p className="mt-3 text-xs leading-relaxed text-[#9AA2AE]">
          {t.convDeleteConfirmDesc}{' '}
          <span className="font-medium text-[#E4E7EC]">&ldquo;{title}&rdquo;</span>
        </p>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-[#2B2E36] bg-[#1B1D22] px-3.5 py-2 text-xs font-medium text-[#DCE0E8] transition-colors hover:bg-[#252830]"
          >
            {t.cancel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="rounded-lg bg-[#E53935] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#DC2626]"
          >
            {t.convDelete}
          </button>
        </div>
      </div>
    </div>
  );
};
