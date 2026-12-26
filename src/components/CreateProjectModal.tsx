import React, { useEffect, useState } from 'react';
import { Briefcase, FolderPlus, LayoutDashboard, Layers, Store, X } from 'lucide-react';
import { DEV_TEMPLATES, type DevTemplateId } from '../lib/devTemplates';
import { getTranslations, type AppLanguage } from '../lib/i18n';

interface CreateProjectModalProps {
  open: boolean;
  language: AppLanguage;
  onCancel: () => void;
  onCreate: (name: string, templateId: DevTemplateId) => void;
}

const TEMPLATE_ICONS: Record<DevTemplateId, React.ComponentType<{ className?: string }>> = {
  blank: FolderPlus,
  store: Store,
  portfolio: Briefcase,
  landing: Layers,
  dashboard: LayoutDashboard,
};

export const CreateProjectModal: React.FC<CreateProjectModalProps> = ({
  open,
  language,
  onCancel,
  onCreate,
}) => {
  const t = getTranslations(language);
  const [templateId, setTemplateId] = useState<DevTemplateId>('blank');
  const [name, setName] = useState('meu-projeto');
  const [nameEdited, setNameEdited] = useState(false);

  useEffect(() => {
    if (open) {
      setTemplateId('blank');
      setName('meu-projeto');
      setNameEdited(false);
    }
  }, [open]);

  if (!open) return null;

  const getTemplateLabel = (meta: (typeof DEV_TEMPLATES)[number]) =>
    language === 'en'
      ? meta.labelEn
      : language === 'es'
        ? meta.labelEs
        : language === 'fr'
          ? meta.labelFr
          : meta.labelPt;

  const getTemplateDesc = (meta: (typeof DEV_TEMPLATES)[number]) =>
    language === 'en'
      ? meta.descEn
      : language === 'es'
        ? meta.descEs
        : language === 'fr'
          ? meta.descFr
          : meta.descPt;

  const handleSelectTemplate = (id: DevTemplateId, defaultName: string) => {
    setTemplateId(id);
    if (!nameEdited) {
      setName(defaultName);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name
      .trim()
      .replace(/[<>:"/\\|?*]+/g, '-')
      .replace(/^\.+|\.+$/g, '')
      .slice(0, 80);
    onCreate(cleaned || 'vortex-project', templateId);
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
        className="w-full max-w-lg rounded-2xl border border-[#2B2E36] bg-[#15161A] p-5 shadow-2xl"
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

        <div className="mt-4">
          <span className="text-[11px] font-medium text-[#A2AAB7]">{t.devTemplateLabel}</span>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {DEV_TEMPLATES.map((meta) => {
              const Icon = TEMPLATE_ICONS[meta.id];
              const selected = templateId === meta.id;
              return (
                <button
                  key={meta.id}
                  type="button"
                  onClick={() => handleSelectTemplate(meta.id, meta.defaultName)}
                  className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition-colors ${
                    selected
                      ? 'border-[#E53935] bg-[#E53935]/10 text-white'
                      : 'border-[#272A32] bg-[#0F1012] text-[#C8CDD6] hover:border-[#3A3F4B] hover:text-white'
                  }`}
                >
                  <span
                    className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
                      selected ? 'bg-[#E53935]/20 text-[#FCA5A5]' : 'bg-[#1B1D24] text-[#8E96A4]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs font-semibold">{getTemplateLabel(meta)}</span>
                    <span className="mt-0.5 block text-[10.5px] leading-snug text-[#8E96A4]">
                      {getTemplateDesc(meta)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <label className="mt-4 block">
          <span className="text-[11px] font-medium text-[#A2AAB7]">{t.devProjectNameLabel}</span>
          <input
            type="text"
            autoFocus
            value={name}
            onChange={(e) => {
              setNameEdited(true);
              setName(e.target.value);
            }}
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
