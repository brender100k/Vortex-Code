import React, { useEffect, useRef, useState } from 'react';
import {
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  updatePassword,
  type User,
} from 'firebase/auth';
import {
  Check,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Loader2,
  Lock,
  Mic,
  Monitor,
  MousePointer2,
  Music2,
  Package,
  Puzzle,
  RefreshCw,
  Shield,
  ShieldCheck,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  ACTION_LABELS,
  ADMIN_EMAIL,
  BUILTIN_FREE_MODELS,
  ELEVENLABS_CURATED_VOICES,
  EXTENSION_VERSION,
  FREE_PROVIDER_KEYS,
  GEMINI_TTS_VOICES,
  PAID_CHAT_PROVIDERS,
  VOICE_PROVIDERS,
  type ApiKeyProviderId,
  type ApiKeyRecord,
  type ChatProviderId,
  type MusicPlatformPreference,
  type PermissionRule,
  type ProviderCatalogMeta,
  type ProviderModelItem,
  type ProviderVoiceItem,
  type UserProfile,
  type VoiceProviderId,
} from '../types/vortex';
import { VORTEX_CURSORS, svgToDataUrl } from '../lib/cursors';
import { getOfficialApiKeyUrl, isOfficialApiKeyUrl } from '../lib/officialLinks';
import { MUSIC_PLATFORM_LABELS } from '../lib/musicCommands';
import { speakText } from '../lib/speech';
import {
  DEFAULT_SPHERE_COLOR,
  normalizeHexColor,
  saveSphereColorLocally,
  SPHERE_COLOR_PRESETS,
} from '../lib/sphereColors';
import { saveContinuousListeningLocally } from '../lib/wakeWord';
import { getTranslations, LANGUAGE_OPTIONS, type AppLanguage } from '../lib/i18n';
import { AdminPanel } from './AdminPanel';
import { VortexCallSphere, type SphereBehaviorMode } from './VortexCallSphere';

export type SettingsTabId =
  | 'free'
  | 'paid'
  | 'voice'
  | 'cursors'
  | 'system'
  | 'extension'
  | 'windows'
  | 'admin';

interface SettingsModalProps {
  open: boolean;
  initialTab?: SettingsTabId;
  onClose: () => void;
  user: User;
  profile: UserProfile;
  apiKeys: Partial<Record<ApiKeyProviderId, ApiKeyRecord>>;
  permissions: PermissionRule[];
  onSaveApiKey: (
    providerId: ApiKeyProviderId,
    apiKey: string,
    items: Array<ProviderModelItem | ProviderVoiceItem>
  ) => Promise<void>;
  onRemoveApiKey: (providerId: ApiKeyProviderId) => Promise<void>;
  onUpdateProfile: (partial: Partial<UserProfile>) => Promise<void>;
  onRevokePermission: (actionKey: string) => Promise<void>;
  onResetFloatingPos: (preset: 'top' | 'center') => void;
  onApplyCursor: (cursorId: string, alsoWindows: boolean) => Promise<void>;
  onRestoreWindowsCursor: () => Promise<void>;
  extensionConnected: boolean;
  extensionConnectedVersion?: string;
  extensionNeedsReload?: boolean;
  onCheckExtensionStatus?: () => void;
  preferredMusicPlatform?: MusicPlatformPreference;
  onChangePreferredMusicPlatform?: (platform: MusicPlatformPreference) => void;
  spotifyStatus?: {
    configured: boolean;
    connected: boolean;
    displayName: string;
    product: string;
  };
  spotifyBusy?: boolean;
  onSpotifyLogin?: () => Promise<void>;
  onSpotifyLogout?: () => Promise<void>;
  language?: AppLanguage;
  onChangeLanguage?: (lang: AppLanguage) => void;
  desktopAiStudioStatus?: {
    hasKey: boolean;
    verified: boolean;
    maskedKey: string;
    encryptionAvailable: boolean;
  };
  onVerifyDesktopAiStudioKey?: (apiKey: string) => Promise<{
    ok: boolean;
    message?: string;
    error?: string;
    maskedKey?: string;
    hasKey?: boolean;
    verified?: boolean;
  }>;
  onRemoveDesktopAiStudioKey?: () => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  initialTab = 'free',
  onClose,
  user,
  profile,
  apiKeys,
  permissions,
  onSaveApiKey,
  onRemoveApiKey,
  onUpdateProfile,
  onRevokePermission,
  onResetFloatingPos,
  onApplyCursor,
  onRestoreWindowsCursor,
  extensionConnected,
  extensionConnectedVersion,
  extensionNeedsReload,
  onCheckExtensionStatus,
  preferredMusicPlatform = 'ask',
  onChangePreferredMusicPlatform,
  spotifyStatus,
  spotifyBusy = false,
  onSpotifyLogin,
  onSpotifyLogout,
  language = 'pt',
  onChangeLanguage,
  desktopAiStudioStatus,
  onVerifyDesktopAiStudioKey,
  onRemoveDesktopAiStudioKey,
}) => {
  const t = getTranslations(language);
  const [tab, setTab] = useState<SettingsTabId>(initialTab);
  const [voiceSubTab, setVoiceSubTab] = useState<ApiKeyProviderId>('elevenlabs');
  const [draftKeys, setDraftKeys] = useState<Partial<Record<ApiKeyProviderId, string>>>({});
  const [showKey, setShowKey] = useState<Partial<Record<ApiKeyProviderId, boolean>>>({});
  const [busyProvider, setBusyProvider] = useState<ApiKeyProviderId | null>(null);
  const [feedback, setFeedback] = useState<
    Partial<Record<ApiKeyProviderId, { kind: 'ok' | 'error'; text: string }>>
  >({});
  const [testingVoice, setTestingVoice] = useState(false);
  const [draftSphereColor, setDraftSphereColor] = useState<string>(() =>
    normalizeHexColor(profile.sphereColor, DEFAULT_SPHERE_COLOR)
  );
  const [sphereHexInput, setSphereHexInput] = useState<string>(() =>
    normalizeHexColor(profile.sphereColor, DEFAULT_SPHERE_COLOR)
  );
  const [spherePreviewMode, setSpherePreviewMode] = useState<SphereBehaviorMode>('idle');
  const [savingSphereColor, setSavingSphereColor] = useState(false);
  const [sphereColorSavedMsg, setSphereColorSavedMsg] = useState('');
  const [readyToPasteProvider, setReadyToPasteProvider] = useState<ApiKeyProviderId | null>(null);
  const keyInputRefs = useRef<Partial<Record<ApiKeyProviderId, HTMLInputElement | null>>>({});
  const pendingReturnProviderRef = useRef<ApiKeyProviderId | null>(null);

  useEffect(() => {
    const clean = normalizeHexColor(profile.sphereColor, DEFAULT_SPHERE_COLOR);
    setDraftSphereColor(clean);
    setSphereHexInput(clean);
  }, [profile.sphereColor]);

  useEffect(() => {
    if (!open) return;
    const focusPendingInput = () => {
      const pid = pendingReturnProviderRef.current;
      if (!pid) return;
      pendingReturnProviderRef.current = null;
      setReadyToPasteProvider(pid);
      window.setTimeout(() => {
        const el = keyInputRefs.current[pid];
        if (el) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          el.focus();
          el.select();
        }
      }, 120);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') focusPendingInput();
    };
    window.addEventListener('focus', focusPendingInput);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('focus', focusPendingInput);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [open]);

  const handleOpenOfficialApiLink = async (providerId: ApiKeyProviderId, fallbackUrl: string) => {
    const candidate = getOfficialApiKeyUrl(providerId) || fallbackUrl;
    if (!isOfficialApiKeyUrl(candidate, providerId)) {
      setFeedback((prev) => ({
        ...prev,
        [providerId]: {
          kind: 'error',
          text: 'Endereço bloqueado: apenas o link oficial https:// deste serviço é permitido.',
        },
      }));
      return;
    }
    pendingReturnProviderRef.current = providerId;
    setReadyToPasteProvider(providerId);
    const desktop = window.vortexDesktop;
    if (desktop?.isDesktop && desktop.openExternal) {
      const res = await desktop.openExternal(candidate, { apiProviderId: providerId });
      if (!res?.ok) {
        pendingReturnProviderRef.current = null;
        setFeedback((prev) => ({
          ...prev,
          [providerId]: {
            kind: 'error',
            text: res?.error || 'Não foi possível abrir o navegador padrão.',
          },
        }));
        return;
      }
    } else {
      window.open(candidate, '_blank', 'noopener,noreferrer');
    }
    setFeedback((prev) => ({
      ...prev,
      [providerId]: {
        kind: 'ok',
        text: 'Link oficial aberto no navegador padrão. Ao voltar, cole a chave aqui e clique em Verificar.',
      },
    }));
  };

  // Change password state
  const [currentPwd, setCurrentPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmNewPwd, setConfirmNewPwd] = useState('');
  const [pwdBusy, setPwdBusy] = useState(false);
  const [pwdFeedback, setPwdFeedback] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [resetLinkBusy, setResetLinkBusy] = useState(false);

  const isAdmin = (user.email || '').toLowerCase() === ADMIN_EMAIL;

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwdFeedback(null);
    if (!user.email) {
      setPwdFeedback({ kind: 'error', text: 'Não foi possível identificar o e-mail da conta.' });
      return;
    }
    if (!currentPwd) {
      setPwdFeedback({ kind: 'error', text: 'Digite sua senha atual para confirmar sua identidade.' });
      return;
    }
    if (newPwd.length < 10) {
      setPwdFeedback({ kind: 'error', text: 'A nova senha precisa ter pelo menos 10 caracteres.' });
      return;
    }
    if (newPwd !== confirmNewPwd) {
      setPwdFeedback({ kind: 'error', text: 'A confirmação da nova senha não coincide.' });
      return;
    }
    if (newPwd === currentPwd) {
      setPwdFeedback({ kind: 'error', text: 'A nova senha precisa ser diferente da senha atual.' });
      return;
    }

    setPwdBusy(true);
    try {
      const cred = EmailAuthProvider.credential(user.email, currentPwd);
      await reauthenticateWithCredential(user, cred);
      await updatePassword(user, newPwd);
      setCurrentPwd('');
      setNewPwd('');
      setConfirmNewPwd('');
      setPwdFeedback({
        kind: 'ok',
        text: 'Senha alterada com sucesso! Suas chaves de API e conversas continuam salvas na conta.',
      });
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      const map: Record<string, string> = {
        'auth/wrong-password': 'A senha atual está incorreta.',
        'auth/invalid-credential': 'A senha atual está incorreta.',
        'auth/weak-password': 'A nova senha é fraca. Use pelo menos 10 caracteres.',
        'auth/too-many-requests': 'Muitas tentativas. Aguarde um pouco e tente novamente.',
        'auth/requires-recent-login': 'Saia e entre novamente antes de alterar a senha.',
      };
      setPwdFeedback({
        kind: 'error',
        text: map[code] || (err instanceof Error ? err.message : 'Não foi possível trocar a senha.'),
      });
    } finally {
      setPwdBusy(false);
    }
  };

  const handleSendResetLinkInSettings = async () => {
    if (!user.email) return;
    setResetLinkBusy(true);
    setPwdFeedback(null);
    try {
      auth.languageCode = 'pt-BR';
      await sendPasswordResetEmail(auth, user.email);
      setPwdFeedback({
        kind: 'ok',
        text: `Enviamos um link de troca de senha para ${user.email}. Confira também Spam / Lixo eletrônico.`,
      });
    } catch (err) {
      setPwdFeedback({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Erro ao enviar link de redefinição.',
      });
    } finally {
      setResetLinkBusy(false);
    }
  };

  React.useEffect(() => {
    if (open) setTab(initialTab);
  }, [initialTab, open]);

  if (!open) return null;

  const isDesktopEnv = typeof window !== 'undefined' && Boolean(window.vortexDesktop?.isDesktop);
  const hasDesktopGeminiKey = Boolean(isDesktopEnv && desktopAiStudioStatus?.verified);

  const verifyAndSave = async (providerId: ApiKeyProviderId, forChatModels = false) => {
    const rawKey = (draftKeys[providerId] || '').trim();
    if (!rawKey) {
      setFeedback((prev) => ({
        ...prev,
        [providerId]: { kind: 'error', text: t.keyPasteFirst },
      }));
      return;
    }

    setBusyProvider(providerId);
    setFeedback((prev) => ({ ...prev, [providerId]: undefined }));

    // On Electron desktop, store Google AI Studio key encrypted via safeStorage (never plaintext!)
    if (isDesktopEnv && providerId === 'gemini_voice' && onVerifyDesktopAiStudioKey) {
      try {
        const res = await onVerifyDesktopAiStudioKey(rawKey);
        if (!res.ok) {
          setFeedback((prev) => ({
            ...prev,
            [providerId]: {
              kind: 'error',
              text: res.error || 'Chave inválida.',
            },
          }));
          return;
        }
        setDraftKeys((prev) => ({ ...prev, [providerId]: '' }));
        setFeedback((prev) => ({
          ...prev,
          [providerId]: {
            kind: 'ok',
            text: res.message || 'Chave válida',
          },
        }));
      } catch (err) {
        setFeedback((prev) => ({
          ...prev,
          [providerId]: {
            kind: 'error',
            text: err instanceof Error ? err.message : 'Falha na verificação.',
          },
        }));
      } finally {
        setBusyProvider(null);
      }
      return;
    }

    try {
      const res = await fetch('/api/providers/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ providerId, apiKey: rawKey }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        verifiedReal?: boolean;
        isFake?: boolean;
        items?: Array<ProviderModelItem | ProviderVoiceItem>;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setFeedback((prev) => ({
          ...prev,
          [providerId]: {
            kind: 'error',
            text: data.error || 'Esta chave de API é falsa ou inválida.',
          },
        }));
        return;
      }

      const items = Array.isArray(data.items) ? data.items : [];
      await onSaveApiKey(providerId, rawKey, items);
      setDraftKeys((prev) => ({ ...prev, [providerId]: '' }));
      setFeedback((prev) => ({
        ...prev,
        [providerId]: {
          kind: 'ok',
          text: forChatModels
            ? 'Chave válida'
            : `Chave real verificada e salva na conta! (${items.length} ${
                providerId === 'cartesia' || providerId === 'elevenlabs' || providerId === 'gemini_voice'
                  ? 'vozes liberadas'
                  : 'modelos disponíveis'
              })`,
        },
      }));

      if (
        !forChatModels &&
        (providerId === 'cartesia' || providerId === 'elevenlabs' || providerId === 'gemini_voice') &&
        items.length > 0
      ) {
        const first = items[0] as ProviderVoiceItem;
        await onUpdateProfile({
          voiceProvider: providerId,
          voiceId: first.id,
          voiceName: first.name,
        });
      }
    } catch (err) {
      setFeedback((prev) => ({
        ...prev,
        [providerId]: {
          kind: 'error',
          text: err instanceof Error ? err.message : 'Falha na verificação.',
        },
      }));
    } finally {
      setBusyProvider(null);
    }
  };

  const removeKey = async (providerId: ApiKeyProviderId) => {
    setBusyProvider(providerId);
    try {
      if (isDesktopEnv && providerId === 'gemini_voice' && onRemoveDesktopAiStudioKey) {
        await onRemoveDesktopAiStudioKey();
      } else {
        await onRemoveApiKey(providerId);
      }
      setFeedback((prev) => ({
        ...prev,
        [providerId]: { kind: 'ok', text: isDesktopEnv && providerId === 'gemini_voice' ? 'Chave removida do armazenamento seguro.' : 'Chave removida da conta.' },
      }));
      if (profile.activeProvider === providerId) {
        await onUpdateProfile({
          activeProvider: 'free_gemini',
          activeModel: 'gemini-helium',
          activeModelHasVision: true,
        });
      }
      if (profile.voiceProvider === providerId) {
        await onUpdateProfile({
          voiceProvider: 'browser',
          voiceId: '',
          voiceName: 'Voz do navegador',
        });
      }
    } finally {
      setBusyProvider(null);
    }
  };

  const renderApiKeyCard = (
    meta: ProviderCatalogMeta,
    isChat: boolean,
    options?: { forChatModelsOnly?: boolean }
  ) => {
    const forChatModelsOnly = Boolean(options?.forChatModelsOnly);
    const useSafeStorageCard = isDesktopEnv && meta.id === 'gemini_voice';
    const saved = apiKeys[meta.id];
    const hasSaved = useSafeStorageCard ? hasDesktopGeminiKey : Boolean(saved);
    const maskedDisplay = useSafeStorageCard
      ? desktopAiStudioStatus?.maskedKey || ''
      : saved?.maskedKey || '';
    const draft = draftKeys[meta.id] || '';
    const isBusy = busyProvider === meta.id;
    const msg = feedback[meta.id];
    const models = (saved?.items || []) as ProviderModelItem[];
    const savedVoices = (saved?.items || []) as ProviderVoiceItem[];
    const voices =
      meta.id === 'elevenlabs'
        ? savedVoices.length >= 6
          ? savedVoices.slice(0, 6)
          : ELEVENLABS_CURATED_VOICES
        : meta.id === 'gemini_voice'
          ? GEMINI_TTS_VOICES
          : savedVoices;

    return (
      <div key={meta.id} className="rounded-xl border border-[#272A32] bg-[#131417] p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-display text-sm font-semibold text-white">{meta.name}</h3>
              <span className="text-xs text-[#7E8794]">· {meta.company}</span>
            </div>
            <p className="mt-1 text-xs text-[#8E96A4]">{meta.description}</p>
          </div>
          <button
            type="button"
            onClick={() => void handleOpenOfficialApiLink(meta.id, meta.getApiUrl)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#30343E] bg-[#1C1E24] px-3 py-1.5 text-xs font-medium text-[#E4E7EC] transition-colors hover:border-[#454B58] hover:bg-[#252830] hover:text-white whitespace-nowrap shrink-0"
          >
            <span>Get API</span>
            <ExternalLink className="h-3 w-3" />
          </button>
        </div>

        {hasSaved ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#262932] bg-[#0F1012] px-3 py-2">
            <div className="flex items-center gap-2">
              <Check className="h-4 w-4 text-[#4ADE80]" />
              <span className="font-mono text-xs text-[#D0D5DD]">{maskedDisplay}</span>
              <span className="text-xs text-[#4ADE80]">
                {useSafeStorageCard
                  ? t.keyValidSafeStorage
                  : t.keySavedFirebase}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void removeKey(meta.id)}
              disabled={isBusy}
              className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium text-[#FCA5A5] transition-colors hover:bg-[#E53935]/15 disabled:opacity-50"
            >
              {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
              <span>{t.remove}</span>
            </button>
          </div>
        ) : (
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <input
                ref={(el) => {
                  keyInputRefs.current[meta.id] = el;
                }}
                type={showKey[meta.id] ? 'text' : 'password'}
                value={draft}
                onChange={(e) => {
                  setDraftKeys((prev) => ({ ...prev, [meta.id]: e.target.value }));
                  if (readyToPasteProvider === meta.id) setReadyToPasteProvider(null);
                }}
                placeholder={
                  readyToPasteProvider === meta.id
                    ? 'Cole a chave aqui (Ctrl+V) e clique em Verificar'
                    : meta.keyPlaceholder
                }
                className={`w-full rounded-lg border bg-[#0F1012] py-2 pl-3 pr-9 font-mono text-xs text-[#F2F3F5] placeholder-[#565E6B] focus:border-[#4A505E] ${
                  readyToPasteProvider === meta.id
                    ? 'border-[#E53935]/80 ring-1 ring-[#E53935]/40'
                    : 'border-[#2A2D35]'
                }`}
              />
              <button
                type="button"
                onClick={() => setShowKey((prev) => ({ ...prev, [meta.id]: !prev[meta.id] }))}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6E7785] hover:text-[#D0D5DD]"
                aria-label="Mostrar ou ocultar chave"
              >
                {showKey[meta.id] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
            <button
              type="button"
              onClick={() => void verifyAndSave(meta.id, forChatModelsOnly)}
              disabled={isBusy}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#E53935] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#DC2626] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {isBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
              <span>{forChatModelsOnly ? t.verify : t.verifyAndSave}</span>
            </button>
          </div>
        )}

        {msg && (
          <p className={`mt-2 text-xs font-medium ${msg.kind === 'ok' ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'}`}>
            {msg.text}
          </p>
        )}

        {hasSaved && isChat && models.length > 0 && (
          <div className="mt-3 border-t border-[#22252C] pt-3">
            <label className="mb-1.5 block text-xs font-medium text-[#A4ACB8]">
              Escolha o modelo ({models.length} disponíveis nessa chave)
            </label>
            <div className="max-h-44 space-y-1 overflow-y-auto pr-1">
              {models.map((m) => {
                const isSelected =
                  profile.activeProvider === meta.id && profile.activeModel === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      void onUpdateProfile({
                        activeProvider: meta.id as ChatProviderId,
                        activeModel: m.id,
                        activeModelHasVision: Boolean(m.hasVision),
                      })
                    }
                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'border-[#E53935]/70 bg-[#E53935]/12 text-white'
                        : 'border-[#23262E] bg-[#0F1012] text-[#C8CDD6] hover:border-[#353944] hover:text-white'
                    }`}
                  >
                    <span className="truncate pr-2 font-mono">{m.name || m.id}</span>
                    <span className="flex shrink-0 items-center gap-2 text-[11px] text-[#8E96A4]">
                      {typeof m.isFree === 'boolean' && (
                        <span
                          className={
                            m.isFree
                              ? 'text-[#86EFAC] font-medium'
                              : 'text-[#FCD34D] font-medium'
                          }
                        >
                          {m.isFree ? 'Grátis' : 'Pago'}
                        </span>
                      )}
                      <span>
                        {m.hasVision ? 'Com visão' : 'Sem visão'}
                        {isSelected ? ' · Ativo' : ''}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {hasSaved && forChatModelsOnly && (
          <div className="mt-3 border-t border-[#22252C] pt-3">
            <p className="text-xs text-[#86EFAC]">
              {useSafeStorageCard
                ? 'Chave válida e protegida com safeStorage. Gemini Flash e Gemini Flash Lite estão liberados acima.'
                : 'Chave válida. Gemini Flash e Gemini Flash Lite estão liberados acima.'}
            </p>
          </div>
        )}

        {hasSaved && !isChat && !forChatModelsOnly && (
          <div className="mt-3 border-t border-[#22252C] pt-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-medium text-[#A4ACB8]">
                {meta.id === 'elevenlabs'
                  ? '6 vozes selecionadas (3 masculinas grossas e 3 femininas)'
                  : meta.id === 'gemini_voice'
                    ? '3 vozes Gemini liberadas pela sua chave real'
                    : 'Selecione a voz para o modo ligação'}
              </span>
              <button
                type="button"
                disabled={testingVoice}
                onClick={async () => {
                  setTestingVoice(true);
                  const selectedVoiceId =
                    profile.voiceProvider === meta.id ? profile.voiceId : voices[0]?.id || '';
                  await speakText({
                    text: 'Estou pronto para ajudar o senhor no Vortex Code.',
                    provider: meta.id as VoiceProviderId,
                    apiKey: useSafeStorageCard ? '' : saved?.apiKey || '',
                    voiceId: selectedVoiceId,
                    onEnd: () => setTestingVoice(false),
                  });
                }}
                className="inline-flex items-center gap-1.5 rounded-md border border-[#30343E] bg-[#1C1E24] px-2.5 py-1 text-xs text-[#E4E7EC] hover:bg-[#262932]"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>{testingVoice ? 'Falando...' : 'Testar voz'}</span>
              </button>
            </div>
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {voices.map((v) => {
                const isSelected = profile.voiceProvider === meta.id && profile.voiceId === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() =>
                      void onUpdateProfile({
                        voiceProvider: meta.id as VoiceProviderId,
                        voiceId: v.id,
                        voiceName: v.name,
                      })
                    }
                    className={`flex flex-col items-start rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                      isSelected
                        ? 'border-[#E53935]/70 bg-[#E53935]/12 text-white'
                        : 'border-[#23262E] bg-[#0F1012] text-[#C8CDD6] hover:border-[#353944]'
                    }`}
                  >
                    <span className="font-medium text-white">
                      {v.name} {isSelected ? '· Ativa' : ''}
                    </span>
                    <span className="text-[11px] text-[#8E96A4]">
                      {v.description || 'Voz verificada'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  };

  const tabs: Array<{ id: SettingsTabId; label: string; icon: React.ReactNode }> = [
    { id: 'free', label: t.tabFree, icon: <Check className="h-4 w-4" /> },
    { id: 'paid', label: t.tabPaid, icon: <ShieldCheck className="h-4 w-4" /> },
    { id: 'voice', label: t.tabVoice, icon: <Mic className="h-4 w-4" /> },
    { id: 'cursors', label: t.tabCursors, icon: <MousePointer2 className="h-4 w-4" /> },
    { id: 'system', label: t.tabSystem, icon: <Monitor className="h-4 w-4" /> },
    { id: 'extension', label: t.tabExtension, icon: <Puzzle className="h-4 w-4" /> },
    { id: 'windows', label: t.tabWindows, icon: <Package className="h-4 w-4" /> },
    ...(isAdmin ? [{ id: 'admin' as const, label: t.tabAdmin, icon: <Shield className="h-4 w-4 text-[#E53935]" /> }] : []),
  ];

  const activeVoiceMeta = VOICE_PROVIDERS.find((v) => v.id === voiceSubTab) || VOICE_PROVIDERS[0];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
    >
      <div className="flex h-[86vh] w-full max-w-[960px] flex-col overflow-hidden rounded-2xl border border-[#2C3038] bg-[#16171A] shadow-2xl md:flex-row">
        <aside className="flex w-full shrink-0 flex-row gap-1 overflow-x-auto border-b border-[#252830] bg-[#111215] p-3 md:w-[224px] md:flex-col md:overflow-x-visible md:border-b-0 md:border-r">
          <div className="mb-2 hidden px-2.5 pt-1 md:block">
            <h2 className="font-display text-sm font-semibold text-white">{t.settingsTitle}</h2>
            <p className="mt-0.5 text-xs text-[#7E8794]">Vortex Code</p>
          </div>
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 md:w-full ${
                tab === item.id
                  ? 'bg-[#22252C] text-white'
                  : 'text-[#8C94A0] hover:bg-[#191B21] hover:text-[#D8DCE3]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-center justify-between border-b border-[#252830] px-6 py-4">
            <div>
              <h3 className="font-display text-base font-semibold text-white">
                {tabs.find((item) => item.id === tab)?.label}
              </h3>
              <p className="text-xs text-[#8E96A4]">
                {t.settingsSavedNote}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-2 text-[#8C94A0] transition-colors hover:bg-[#23262E] hover:text-white"
              aria-label={t.settingsCloseAria}
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-6">
            {tab === 'free' && (
              <>
                <div className="space-y-2">
                  <p className="text-xs font-medium text-[#A4ACB8]">
                    {isDesktopEnv
                      ? hasDesktopGeminiKey
                        ? t.freeDesktopVerified
                        : t.freeDesktopLocked
                      : t.freeWebHeader}
                  </p>
                  {BUILTIN_FREE_MODELS.map((m) => {
                    const locked = isDesktopEnv && !hasDesktopGeminiKey;
                    const isSelected =
                      !locked &&
                      profile.activeProvider === m.provider &&
                      profile.activeModel === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={locked}
                        onClick={() => {
                          if (locked) return;
                          void onUpdateProfile({
                            activeProvider: m.provider,
                            activeModel: m.id,
                            activeModelHasVision: m.hasVision,
                          });
                        }}
                        className={`flex w-full items-center justify-between rounded-xl border p-4 text-left transition-colors ${
                          locked
                            ? 'cursor-not-allowed border-[#22252C] bg-[#101114] opacity-60'
                            : isSelected
                              ? 'border-[#E53935]/70 bg-[#E53935]/10'
                              : 'border-[#272A32] bg-[#131417] hover:border-[#373B46]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            {locked && <Lock className="h-3.5 w-3.5 text-[#7E8794]" />}
                            <span className="font-display text-sm font-semibold text-white">
                              {isDesktopEnv
                                ? m.id === 'gemini-helium'
                                  ? 'Gemini Flash'
                                  : 'Gemini Flash Lite'
                                : m.name}
                            </span>
                            <span className="text-xs font-medium text-[#86EFAC]">
                              · Grátis
                            </span>
                            <span className="text-xs text-[#8E96A4]">
                              · {m.hasVision ? t.withVision : t.noVision}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-[#8C94A0]">{m.note}</p>
                        </div>
                        <span className="text-xs font-medium text-[#E4E7EC]">
                          {locked ? t.locked : isSelected ? t.selected : t.use}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <div className="pt-2">
                  <p className="mb-2 text-xs font-medium text-[#A4ACB8]">
                    {t.aiStudioSectionTitle}
                  </p>
                  {VOICE_PROVIDERS.filter((v) => v.id === 'gemini_voice').map((meta) =>
                    renderApiKeyCard(
                      {
                        ...meta,
                        name: t.aiStudioCardName,
                        description: isDesktopEnv ? t.aiStudioCardDescDesktop : t.aiStudioCardDescWeb,
                        keyPlaceholder: 'AIza... / AQ...',
                      },
                      false,
                      { forChatModelsOnly: true }
                    )
                  )}
                </div>
                <div className="pt-2">
                  <p className="mb-2 text-xs font-medium text-[#A4ACB8]">
                    {t.openRouterSection}
                  </p>
                  {FREE_PROVIDER_KEYS.map((meta) => renderApiKeyCard(meta, true))}
                </div>
              </>
            )}

            {tab === 'paid' && (
              <div className="space-y-4">
                {PAID_CHAT_PROVIDERS.map((meta) => renderApiKeyCard(meta, true))}
              </div>
            )}

            {tab === 'voice' && (
              <div className="space-y-4">
                {/* Living 3D Sphere Appearance & Custom Color Picker */}
                <div className="rounded-xl border border-[#272A32] bg-[#131417] p-4">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
                    <div className="flex shrink-0 flex-col items-center justify-center rounded-xl border border-[#23262E] bg-[#0B0C0F] p-3">
                      <VortexCallSphere
                        variant="full"
                        size={156}
                        color={draftSphereColor}
                        mode={spherePreviewMode}
                        energy={spherePreviewMode === 'speaking' ? 0.72 : spherePreviewMode === 'listening' ? 0.36 : 0.14}
                        isAiSpeaking={spherePreviewMode === 'speaking'}
                        isUserSpeaking={spherePreviewMode === 'listening'}
                        isThinking={spherePreviewMode === 'thinking'}
                        ariaLabel="Prévia ao vivo da esfera Vortex"
                      />
                      <div className="mt-2 flex flex-wrap justify-center gap-1">
                        {(
                          [
                            { id: 'idle', label: 'Parada' },
                            { id: 'listening', label: 'Ouvindo' },
                            { id: 'thinking', label: 'Pensando' },
                            { id: 'speaking', label: 'Falando' },
                          ] as Array<{ id: SphereBehaviorMode; label: string }>
                        ).map((st) => (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => setSpherePreviewMode(st.id)}
                            className={`rounded-md px-2 py-0.5 text-[10.5px] font-medium transition-colors ${
                              spherePreviewMode === st.id
                                ? 'bg-[#252832] text-white'
                                : 'text-[#848D9A] hover:text-white'
                            }`}
                          >
                            {st.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="min-w-0 flex-1 space-y-3">
                      <div>
                        <h4 className="font-display text-sm font-semibold text-white">
                          Cor da Esfera 3D (Ligação & Painel Flutuante)
                        </h4>
                        <p className="mt-1 text-xs text-[#8E96A4]">
                          Escolha qualquer cor abaixo ou personalize no seletor. A prévia mostra a
                          esfera respirando parada, inclinando ao ouvir, girando em ondas ao pensar
                          e pulsando ao falar.
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {SPHERE_COLOR_PRESETS.map((preset) => {
                          const active = draftSphereColor === preset.hex;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              title={preset.label}
                              onClick={() => {
                                setDraftSphereColor(preset.hex);
                                setSphereHexInput(preset.hex);
                                setSphereColorSavedMsg('');
                              }}
                              className={`h-7 w-7 rounded-full border-2 transition-transform hover:scale-105 ${
                                active ? 'border-white scale-110' : 'border-[#2E323D]'
                              }`}
                              style={{ backgroundColor: preset.hex }}
                            />
                          );
                        })}

                        <label
                          className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#30343E] bg-[#0F1012] px-2.5 py-1.5 text-xs text-[#DCE0E8] hover:border-[#495060]"
                          title="Escolher qualquer cor personalizada"
                        >
                          <input
                            type="color"
                            value={draftSphereColor}
                            onChange={(e) => {
                              const next = normalizeHexColor(e.target.value, draftSphereColor);
                              setDraftSphereColor(next);
                              setSphereHexInput(next);
                              setSphereColorSavedMsg('');
                            }}
                            className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                          />
                          <span>Qualquer cor</span>
                        </label>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          value={sphereHexInput}
                          maxLength={7}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSphereHexInput(val);
                            if (/^#?[0-9a-fA-F]{6}$/.test(val.trim())) {
                              setDraftSphereColor(normalizeHexColor(val, draftSphereColor));
                            }
                            setSphereColorSavedMsg('');
                          }}
                          placeholder="#E53935"
                          className="w-28 rounded-lg border border-[#2A2D35] bg-[#0F1012] px-3 py-1.5 font-mono text-xs text-[#F2F3F5] focus:border-[#4A505E]"
                        />
                        <button
                          type="button"
                          disabled={savingSphereColor}
                          onClick={async () => {
                            const finalHex = normalizeHexColor(draftSphereColor, DEFAULT_SPHERE_COLOR);
                            setSavingSphereColor(true);
                            setSphereColorSavedMsg('');
                            saveSphereColorLocally(finalHex);
                            try {
                              await onUpdateProfile({ sphereColor: finalHex });
                              setSphereColorSavedMsg('Cor salva com sucesso!');
                            } finally {
                              setSavingSphereColor(false);
                            }
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#E53935] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#DC2626] disabled:opacity-60"
                        >
                          {savingSphereColor ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          <span>Salvar cor</span>
                        </button>
                        {sphereColorSavedMsg && (
                          <span className="text-xs font-medium text-[#86EFAC]">
                            {sphereColorSavedMsg}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Continuous Wake-Word Listening (OFF by default) & Global Shortcut */}
                <div className="rounded-xl border border-[#272A32] bg-[#131417] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Mic className="h-4 w-4 text-[#E53935]" />
                        <h4 className="font-display text-sm font-semibold text-white">
                          Escuta contínua ("Vortex") · Segundo plano
                        </h4>
                      </div>
                      <p className="mt-1 text-xs text-[#8E96A4]">
                        Desligada por padrão. Quando ativada, o microfone fica em escuta leve em
                        segundo plano (com indicador de microfone ligado no painel) e responde assim
                        que você disser <strong className="text-white">"Vortex"</strong>, mesmo com a
                        janela na bandeja ou jogando. Você também pode usar{' '}
                        <code className="rounded bg-[#1E2027] px-1.5 py-0.5 font-mono text-[11px] text-[#E4E7EC]">
                          Ctrl+Alt+V
                        </code>{' '}
                        a qualquer momento.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const next = !Boolean(profile.continuousListening);
                        saveContinuousListeningLocally(next);
                        void onUpdateProfile({ continuousListening: next });
                      }}
                      className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        profile.continuousListening
                          ? 'bg-[#16A34A] text-white hover:bg-[#15803D]'
                          : 'border border-[#323640] bg-[#1E2026] text-[#D0D5DD] hover:bg-[#272A32]'
                      }`}
                    >
                      {profile.continuousListening ? 'Ativada' : 'Desativada'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1 rounded-lg bg-[#0F1012] p-1">
                  {VOICE_PROVIDERS.map((vp) => (
                    <button
                      key={vp.id}
                      type="button"
                      onClick={() => setVoiceSubTab(vp.id)}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        voiceSubTab === vp.id
                          ? 'bg-[#22252C] text-white'
                          : 'text-[#8C94A0] hover:text-[#DCE0E8]'
                      }`}
                    >
                      {vp.id === 'gemini_voice' ? 'Gemini (HTTP)' : vp.name}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      void onUpdateProfile({
                        voiceProvider: 'browser',
                        voiceId: '',
                        voiceName: 'Voz do navegador',
                      })
                    }
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      profile.voiceProvider === 'browser'
                        ? 'bg-[#2E323C] text-white'
                        : 'text-[#8C94A0] hover:text-[#DCE0E8]'
                    }`}
                  >
                    Voz local {profile.voiceProvider === 'browser' ? '· Ativa' : ''}
                  </button>
                </div>

                {renderApiKeyCard(activeVoiceMeta, false)}
              </div>
            )}

            {tab === 'cursors' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#272A32] bg-[#131417] p-4">
                  <div>
                    <h4 className="font-display text-sm font-semibold text-white">
                      Aplicar cursor no Windows também
                    </h4>
                    <p className="mt-1 text-xs text-[#8E96A4]">
                      Quando ativado no aplicativo desktop (.exe), o cursor escolhido é salvo
                      permanentemente no seu Windows até você trocar ou restaurar o padrão.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void onApplyCursor(
                          profile.cursorId || 'vortex_crimson',
                          !profile.cursorOnWindows
                        )
                      }
                      className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        profile.cursorOnWindows
                          ? 'bg-[#E53935] text-white'
                          : 'border border-[#323640] bg-[#1E2026] text-[#DCE0E8] hover:bg-[#272A32]'
                      }`}
                    >
                      {profile.cursorOnWindows ? 'Ativo no PC também' : 'Usar no meu PC também'}
                    </button>
                    <button
                      type="button"
                      onClick={() => void onRestoreWindowsCursor()}
                      className="rounded-lg border border-[#2E323A] bg-[#181A1F] px-3 py-2 text-xs text-[#9AA2AE] hover:text-white whitespace-nowrap shrink-0"
                    >
                      Restaurar padrão
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4">
                  {VORTEX_CURSORS.map((cur) => {
                    const selected = (profile.cursorId || 'default') === cur.id;
                    return (
                      <button
                        key={cur.id}
                        type="button"
                        onClick={() => void onApplyCursor(cur.id, Boolean(profile.cursorOnWindows))}
                        className={`flex flex-col items-center gap-2 rounded-xl border p-3.5 text-center transition-colors ${
                          selected
                            ? 'border-[#E53935]/80 bg-[#E53935]/12 text-white'
                            : 'border-[#272A32] bg-[#131417] text-[#C8CDD6] hover:border-[#3A3F4B] hover:text-white'
                        }`}
                      >
                        <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-[#252830] bg-[#0F1012]">
                          {cur.svg ? (
                            <img
                              src={svgToDataUrl(cur.svg)}
                              alt={cur.name}
                              className="h-8 w-8"
                            />
                          ) : (
                            <MousePointer2 className="h-6 w-6 text-[#9AA2AE]" />
                          )}
                        </div>
                        <div>
                          <p className="text-xs font-medium">{cur.name}</p>
                          <p className="text-[10.5px] text-[#7E8794]">{cur.styleNote}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {tab === 'system' && (
              <div className="space-y-5">
                {/* Interface Language Selector */}
                <div className="rounded-xl border border-[#272A32] bg-[#131417] p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <Globe className="h-4 w-4 text-[#E53935]" />
                        <h4 className="font-display text-sm font-semibold text-white">
                          {t.langSectionTitle}
                        </h4>
                      </div>
                      <p className="mt-1 text-xs text-[#8E96A4]">{t.langSectionDesc}</p>
                      <p className="mt-1 text-[11px] text-[#7E8794]">{t.langAiNote}</p>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {LANGUAGE_OPTIONS.map((opt) => {
                      const active = language === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => onChangeLanguage?.(opt.id)}
                          className={`rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                            active
                              ? 'border-[#E53935]/75 bg-[#E53935]/15 text-white'
                              : 'border-[#272A32] bg-[#0F1012] text-[#A4ACB8] hover:border-[#3A3F4B] hover:text-white'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="rounded-xl border border-[#272A32] bg-[#131417] p-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h4 className="font-display text-sm font-semibold text-white">
                        {t.floatingTitle}
                      </h4>
                      <p className="mt-1 text-xs text-[#8E96A4]">
                        {t.floatingDesc}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateProfile({
                          floatingPanelEnabled: !profile.floatingPanelEnabled,
                        })
                      }
                      className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        profile.floatingPanelEnabled
                          ? 'bg-[#E53935] text-white hover:bg-[#DC2626]'
                          : 'border border-[#323640] bg-[#1E2026] text-[#D0D5DD] hover:bg-[#272A32]'
                      }`}
                    >
                      {profile.floatingPanelEnabled ? t.enabled : t.enable}
                    </button>
                  </div>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      onClick={() => onResetFloatingPos('top')}
                      className="rounded-md border border-[#2E323A] bg-[#1B1D23] px-3 py-1.5 text-xs text-[#C8CDD6] hover:bg-[#252830] hover:text-white"
                    >
                      {t.positionTop}
                    </button>
                    <button
                      type="button"
                      onClick={() => onResetFloatingPos('center')}
                      className="rounded-md border border-[#2E323A] bg-[#1B1D23] px-3 py-1.5 text-xs text-[#C8CDD6] hover:bg-[#252830] hover:text-white"
                    >
                      {t.positionCenter}
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-[#272A32] bg-[#131417] p-4">
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h4 className="font-display text-sm font-semibold text-white">
                        {t.bgTitle}
                      </h4>
                      <p className="mt-1 text-xs text-[#8E96A4]">
                        {t.bgDesc} · Falar/parar rápido:{' '}
                        <code className="rounded bg-[#1E2027] px-1 py-0.5 font-mono text-[11px] text-[#E4E7EC]">
                          Ctrl+Alt+V
                        </code>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void onUpdateProfile({ runInBackground: !profile.runInBackground })
                      }
                      className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        profile.runInBackground
                          ? 'bg-[#F2F3F5] text-[#0F1012] hover:bg-white'
                          : 'border border-[#323640] bg-[#1E2026] text-[#D0D5DD] hover:bg-[#272A32]'
                      }`}
                    >
                      {profile.runInBackground ? t.enabled : t.disabled}
                    </button>
                  </div>
                </div>

                <div className="rounded-xl border border-[#272A32] bg-[#131417] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <KeyRound className="h-4 w-4 text-[#E53935]" />
                      <h4 className="font-display text-sm font-semibold text-white">
                        Trocar senha da conta
                      </h4>
                    </div>
                    <button
                      type="button"
                      disabled={resetLinkBusy}
                      onClick={() => void handleSendResetLinkInSettings()}
                      className="text-xs text-[#9AA2AE] underline-offset-2 hover:text-white hover:underline disabled:opacity-50"
                    >
                      {resetLinkBusy ? 'Enviando...' : 'Prefiro receber link por e-mail'}
                    </button>
                  </div>
                  <p className="mt-1 text-xs text-[#8E96A4]">
                    Conta atual: <span className="font-mono text-[#D0D5DD]">{user.email}</span>.
                    Trocar a senha mantém todas as suas chaves de API e conversas intactas.
                  </p>

                  <form onSubmit={handleChangePassword} className="mt-3 space-y-2.5">
                    <div>
                      <label className="mb-1 block text-[11px] font-medium text-[#A4ACB8]">
                        Senha atual
                      </label>
                      <input
                        type="password"
                        value={currentPwd}
                        onChange={(e) => setCurrentPwd(e.target.value)}
                        placeholder="Digite sua senha atual"
                        autoComplete="current-password"
                        className="w-full rounded-lg border border-[#2A2D35] bg-[#0F1012] px-3 py-2 text-xs text-[#F2F3F5] placeholder-[#565E6B] focus:border-[#4A505E]"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <div>
                        <div className="mb-1 flex items-center justify-between">
                          <label className="text-[11px] font-medium text-[#A4ACB8]">
                            Nova senha
                          </label>
                          <span
                            className={`text-[10.5px] tabular-nums ${
                              newPwd.length >= 10 ? 'text-[#4ADE80]' : 'text-[#7E8794]'
                            }`}
                          >
                            {newPwd.length}/10+
                          </span>
                        </div>
                        <input
                          type="password"
                          value={newPwd}
                          onChange={(e) => setNewPwd(e.target.value)}
                          placeholder="Mínimo 10 caracteres"
                          autoComplete="new-password"
                          className="w-full rounded-lg border border-[#2A2D35] bg-[#0F1012] px-3 py-2 text-xs text-[#F2F3F5] placeholder-[#565E6B] focus:border-[#4A505E]"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-medium text-[#A4ACB8]">
                          Confirmar nova senha
                        </label>
                        <input
                          type="password"
                          value={confirmNewPwd}
                          onChange={(e) => setConfirmNewPwd(e.target.value)}
                          placeholder="Repita a nova senha"
                          autoComplete="new-password"
                          className="w-full rounded-lg border border-[#2A2D35] bg-[#0F1012] px-3 py-2 text-xs text-[#F2F3F5] placeholder-[#565E6B] focus:border-[#4A505E]"
                        />
                      </div>
                    </div>

                    {pwdFeedback && (
                      <p
                        className={`text-xs ${
                          pwdFeedback.kind === 'ok' ? 'text-[#86EFAC]' : 'text-[#FCA5A5]'
                        }`}
                      >
                        {pwdFeedback.text}
                      </p>
                    )}

                    <div className="pt-1">
                      <button
                        type="submit"
                        disabled={pwdBusy}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#E53935] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#DC2626] disabled:opacity-60"
                      >
                        {pwdBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <KeyRound className="h-3.5 w-3.5" />
                        )}
                        <span>Atualizar senha</span>
                      </button>
                    </div>
                  </form>
                </div>

                <div className="rounded-xl border border-[#272A32] bg-[#131417] p-4">
                  <h4 className="font-display text-sm font-semibold text-white">
                    {t.permissionsTitle}
                  </h4>
                  {permissions.length === 0 ? (
                    <p className="mt-2 text-xs text-[#7E8794]">
                      {t.permissionsEmpty}
                    </p>
                  ) : (
                    <div className="mt-3 divide-y divide-[#22252C]">
                      {permissions.map((perm) => (
                        <div
                          key={perm.actionKey}
                          className="flex items-center justify-between py-2.5 text-xs"
                        >
                          <div>
                            <p className="font-medium text-[#E4E7EC]">
                              {ACTION_LABELS[perm.actionKey] || perm.label}
                            </p>
                            <p className="text-[#7E8794]">
                              {t.permissionsNote}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void onRevokePermission(perm.actionKey)}
                            className="rounded-md border border-[#3A2224] bg-[#1A1214] px-2.5 py-1 text-xs text-[#FCA5A5] hover:bg-[#271619]"
                          >
                            {t.revoke}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {tab === 'extension' && (
              <div className="space-y-4">
                <div className="rounded-xl border border-[#272A32] bg-[#131417] p-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h4 className="font-display text-base font-semibold text-white">
                          Vortex Code Bridge v{EXTENSION_VERSION}
                        </h4>
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${
                            extensionConnected && extensionNeedsReload
                              ? 'border-[#F59E0B]/50 bg-[#2E210A]/80 text-[#FCD34D]'
                              : extensionConnected
                                ? 'border-[#16A34A]/50 bg-[#052E16]/80 text-[#86EFAC]'
                                : 'border-[#E53935]/50 bg-[#2A1214]/80 text-[#FCA5A5]'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              extensionConnected && extensionNeedsReload
                                ? 'bg-[#FBBF24]'
                                : extensionConnected
                                  ? 'bg-[#4ADE80]'
                                  : 'bg-[#F87171]'
                            }`}
                          />
                          {extensionConnected && extensionNeedsReload
                            ? `${t.extReloadLabel} v${EXTENSION_VERSION} (v${extensionConnectedVersion})`
                            : extensionConnected
                              ? `${t.extConnectedLabel} · v${extensionConnectedVersion || EXTENSION_VERSION}`
                              : t.extDisconnectedLabel}
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs text-[#8E96A4]">
                        Compatível com <strong className="text-white">Opera GX</strong>, Google
                        Chrome, Microsoft Edge e Brave. Reutiliza uma única aba dedicada de música
                        para Spotify, YouTube, YouTube Music, Deezer e SoundCloud.
                      </p>
                      <p className="mt-2 text-xs text-[#B0B7C3]">
                        {extensionConnected && extensionNeedsReload
                          ? `Sua extensão está na v${extensionConnectedVersion}. Baixe/extraia a v${EXTENSION_VERSION} e clique em Recarregar na página de extensões do navegador.`
                          : extensionConnected
                            ? 'A extensão está conectada e pronta para comandos rápidos.'
                            : typeof window !== 'undefined' && window.vortexDesktop?.isDesktop
                              ? 'Reconectando automaticamente... Se ainda não instalou, siga o passo a passo abaixo.'
                              : 'No navegador web não há ponte local; instale o app Windows (.exe) e carregue a extensão abaixo.'}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {onCheckExtensionStatus && (
                        <button
                          type="button"
                          onClick={onCheckExtensionStatus}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#30343E] bg-[#1C1E24] px-3 py-2.5 text-xs font-medium text-[#E4E7EC] transition-colors hover:bg-[#262932] whitespace-nowrap shrink-0"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span>{t.extCheckNow}</span>
                        </button>
                      )}
                      <a
                        href="/api/extension/download"
                        download={`vortex-code-extension-v${EXTENSION_VERSION}.zip`}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#E53935] px-4 py-2.5 text-xs font-medium text-white transition-colors hover:bg-[#DC2626] whitespace-nowrap shrink-0"
                      >
                        <Download className="h-4 w-4" />
                        <span>{t.extDownloadZip} v{EXTENSION_VERSION} (.zip)</span>
                      </a>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#272A32] bg-[#131417] p-4">
                  <div className="space-y-3">
                    <div>
                      <h5 className="font-display text-sm font-semibold text-white">
                        {t.musicPlatformTitle}
                      </h5>
                      <p className="mt-0.5 text-xs text-[#8E96A4]">
                        {t.musicPlatformDesc}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-[#0F1012] p-1">
                      {(
                        [
                          { id: 'ask', label: 'Perguntar sempre' },
                          { id: 'spotify', label: MUSIC_PLATFORM_LABELS.spotify },
                          { id: 'youtube', label: MUSIC_PLATFORM_LABELS.youtube },
                          { id: 'youtube_music', label: MUSIC_PLATFORM_LABELS.youtube_music },
                          { id: 'deezer', label: MUSIC_PLATFORM_LABELS.deezer },
                          { id: 'soundcloud', label: MUSIC_PLATFORM_LABELS.soundcloud },
                        ] as Array<{ id: MusicPlatformPreference; label: string }>
                      ).map((opt) => {
                        const active = preferredMusicPlatform === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => onChangePreferredMusicPlatform?.(opt.id)}
                            className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                              active
                                ? opt.id === 'spotify'
                                  ? 'border-[#1DB954]/50 bg-[#1DB954]/20 text-[#4ADE80]'
                                  : opt.id === 'ask'
                                    ? 'border-[#4A505E] bg-[#22252C] text-white'
                                    : 'border-[#E53935]/50 bg-[#E53935]/20 text-[#FCA5A5]'
                                : 'border-transparent text-[#8E96A4] hover:text-white'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#272A32] bg-[#131417] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Music2 className="h-4 w-4 text-[#1DB954]" />
                        <h5 className="font-display text-sm font-semibold text-white">
                          Spotify Web API (fallback oficial)
                        </h5>
                      </div>
                      <p className="mt-1 text-xs text-[#8E96A4]">
                        Se o clique no Spotify Web falhar, o Vortex Code usa a API oficial com seu
                        login. Controlar a reprodução remotamente exige uma conta{' '}
                        <strong className="text-[#D0D5DD]">Spotify Premium</strong>.
                      </p>
                      {spotifyStatus?.connected && (
                        <p className="mt-1.5 text-xs font-medium text-[#4ADE80]">
                          Conectado como {spotifyStatus.displayName || 'Spotify'}
                          {spotifyStatus.product ? ` · ${spotifyStatus.product}` : ''}
                        </p>
                      )}
                      {!spotifyStatus?.connected && spotifyStatus && !spotifyStatus.configured && (
                        <p className="mt-1.5 text-xs text-[#FCD34D]">
                          Defina SPOTIFY_CLIENT_ID e SPOTIFY_CLIENT_SECRET no servidor para habilitar o login OAuth.
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {spotifyStatus?.connected ? (
                        <button
                          type="button"
                          disabled={spotifyBusy}
                          onClick={() => void onSpotifyLogout?.()}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#30343E] bg-[#1C1E24] px-3 py-2 text-xs font-medium text-[#FCA5A5] transition-colors hover:bg-[#2A1719] disabled:opacity-60"
                        >
                          {spotifyBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          <span>Desconectar</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={spotifyBusy || !spotifyStatus?.configured}
                          onClick={() => void onSpotifyLogin?.()}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#1DB954] px-3.5 py-2 text-xs font-semibold text-[#0B0E0C] transition-colors hover:bg-[#1ed760] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {spotifyBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                          <span>Conectar Spotify</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-[#272A32] bg-[#131417] p-5 text-xs leading-relaxed text-[#A4ACB8]">
                  <h5 className="mb-2 font-display text-sm font-semibold text-white">
                    Como instalar ou atualizar no Opera GX, Chrome, Edge ou Brave
                  </h5>
                  <ol className="list-decimal space-y-1.5 pl-4">
                    <li>
                      Baixe e extraia o ZIP acima em uma pasta fixa no PC (ou use a pasta{' '}
                      <code className="font-mono text-[#E4E7EC]">extension/</code> do repositório no
                      GitHub).
                    </li>
                    <li>
                      Abra <code className="font-mono text-[#E4E7EC]">opera://extensions</code>{' '}
                      (Opera GX),{' '}
                      <code className="font-mono text-[#E4E7EC]">chrome://extensions</code> (Chrome),{' '}
                      <code className="font-mono text-[#E4E7EC]">edge://extensions</code> (Edge) ou{' '}
                      <code className="font-mono text-[#E4E7EC]">brave://extensions</code> (Brave).
                    </li>
                    <li>Ative o “Modo do desenvolvedor”.</li>
                    <li>
                      Se for a primeira vez, clique em “Carregar sem compactação” e escolha a pasta
                      extraída. Se já tinha a versão anterior, clique em <strong>Recarregar</strong>{' '}
                      no card da extensão.
                    </li>
                    <li>
                      Com o Vortex Code desktop aberto, ela conecta sozinha em segundos.
                    </li>
                  </ol>
                </div>
              </div>
            )}

            {tab === 'windows' && (
              <div className="rounded-xl border border-[#272A32] bg-[#131417] p-5 text-xs leading-relaxed text-[#A4ACB8]">
                <h4 className="font-display text-base font-semibold text-white">
                  Compilação automática Windows (.exe) no GitHub
                </h4>
                <p className="mt-1.5">
                  O workflow <code className="font-mono text-[#E4E7EC]">.github/workflows/build-windows.yml</code>{' '}
                  compila automaticamente o instalador NSIS e o executável portátil com suporte a
                  PowerShell, abrir/fechar apps, Spotify desktop, cursor permanente no Windows, tela
                  ao vivo e ponte da extensão v{EXTENSION_VERSION}.
                </p>
              </div>
            )}

            {tab === 'admin' && isAdmin && <AdminPanel user={user} />}
          </div>
        </div>
      </div>
    </div>
  );
};
