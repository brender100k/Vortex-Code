import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FileText,
  Globe,
  History,
  Loader2,
  Lock,
  LogOut,
  Menu,
  Mic,
  MicOff,
  Monitor,
  MousePointer2,
  Paperclip,
  Phone,
  Plus,
  Puzzle,
  Send,
  Settings,
  Shield,
  ShieldAlert,
  Square,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import { auth, isAuthFlowInProgress } from './lib/firebase';
import {
  appendMessage,
  createConversation,
  deleteConversation,
  deletePermissionRule,
  ensureUserProfile,
  loadApiKeys,
  loadConversations,
  loadMessages,
  loadPermissions,
  loadSystemConfig,
  removeApiKeyRecord,
  saveApiKeyRecord,
  savePermanentPermission,
  touchConversation,
  updateMessageActionStatus,
  updateUserProfile,
} from './lib/vortexStore';
import {
  executeVortexAction,
  grabLiveScreenFrame,
  startLiveScreenShare,
  stopLiveScreenShare,
} from './lib/actions';
import { applyAppCursor, buildWindowsCurBase64 } from './lib/cursors';
import {
  createSpeechRecognizer,
  isDesktopElectron,
  speakText,
  stopSpeaking,
  unlockAudioOutput,
} from './lib/speech';
import {
  ACTION_LABELS,
  ADMIN_EMAIL,
  type ActionHistoryEntry,
  type ActionSourceMeta,
  type ApiKeyProviderId,
  type ApiKeyRecord,
  type AttachmentPayload,
  type ChatMessage,
  type Conversation,
  type DesktopExecutorActionType,
  type PermissionRule,
  type ProviderModelItem,
  type ProviderVoiceItem,
  type SystemConfig,
  type UserProfile,
  type VortexAction,
} from './types/vortex';
import { ActionHistoryModal } from './components/ActionHistoryModal';
import { AudioRecorderBar } from './components/AudioRecorderBar';
import { AuthScreen, VortexLogoMark } from './components/AuthScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingPanel } from './components/FloatingPanel';
import { MessageContent } from './components/MessageContent';
import { PermissionModal } from './components/PermissionModal';
import { SettingsModal, type SettingsTabId } from './components/SettingsModal';
import { SplashScreen } from './components/SplashScreen';
import { VoiceCallModal } from './components/VoiceCallModal';
import { TERMS_STORAGE_KEY, WelcomeTermsScreen } from './components/WelcomeTermsScreen';

const DEFAULT_PROFILE: UserProfile = {
  ownerId: '',
  email: '',
  displayName: 'Senhor',
  activeProvider: 'free_gemini',
  activeModel: 'gemini-helium',
  activeModelHasVision: true,
  voiceProvider: 'browser',
  voiceId: '',
  voiceName: 'Voz do navegador',
  floatingPanelEnabled: false,
  floatingPanelX: 24,
  floatingPanelY: 18,
  runInBackground: true,
  cursorId: 'default',
  cursorOnWindows: false,
};

const QUICK_SUGGESTIONS = [
  'Abra o Spotify e toque música para programar',
  'O que está acontecendo na minha tela agora?',
  'Escreva um script PowerShell para limpar arquivos temporários',
  'Abra o YouTube e procure lofi hip hop',
];

function VortexWorkspace() {
  const [authReady, setAuthReady] = useState(false);
  const [splashDone, setSplashDone] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(TERMS_STORAGE_KEY));
    } catch {
      return false;
    }
  });
  const [user, setUser] = useState<User | null>(null);
  const [loadingData, setLoadingData] = useState(false);

  const [profile, setProfile] = useState<UserProfile>(DEFAULT_PROFILE);
  const [systemConfig, setSystemConfig] = useState<SystemConfig | null>(null);
  const [apiKeys, setApiKeys] = useState<Partial<Record<ApiKeyProviderId, ApiKeyRecord>>>({});
  const [permissions, setPermissions] = useState<PermissionRule[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [liveScreenActive, setLiveScreenActive] = useState(false);
  const [attachment, setAttachment] = useState<AttachmentPayload | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const [dictating, setDictating] = useState(false);
  const [recorderOpen, setRecorderOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTabId>('free');
  const [voiceCallOpen, setVoiceCallOpen] = useState(false);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [aiAudioLevel, setAiAudioLevel] = useState(0);
  const [aiCallMuted, setAiCallMuted] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [callLiveStatus, setCallLiveStatus] = useState('');
  const [lastSpokenReply, setLastSpokenReply] = useState('');
  const [expandedThoughtIds, setExpandedThoughtIds] = useState<Record<string, boolean>>({});
  const [extensionConnected, setExtensionConnected] = useState(false);
  const [desktopAiStudioStatus, setDesktopAiStudioStatus] = useState<{
    hasKey: boolean;
    verified: boolean;
    maskedKey: string;
    encryptionAvailable: boolean;
  }>({ hasKey: false, verified: false, maskedKey: '', encryptionAvailable: true });
  const [toast, setToast] = useState<{ kind: 'info' | 'error'; text: string } | null>(null);

  const [pendingPermission, setPendingPermission] = useState<{
    action: VortexAction;
    convId: string;
    messageId: string;
    confirmationId?: string;
    sourceMeta?: ActionSourceMeta;
  } | null>(null);
  const [actionHistoryOpen, setActionHistoryOpen] = useState(false);
  const [actionHistory, setActionHistory] = useState<ActionHistoryEntry[]>([]);
  const [runningActionId, setRunningActionId] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dictRecRef = useRef<ReturnType<typeof createSpeechRecognizer>>(null);
  const dictBaseInputRef = useRef('');
  const permissionsRef = useRef<PermissionRule[]>([]);
  const liveScreenRef = useRef(false);
  const aiCallMutedRef = useRef(false);
  const sendingRef = useRef(false);
  const messagesRef = useRef<ChatMessage[]>([]);
  const activeConvIdRef = useRef<string | null>(null);
  const skipNextLoadConvIdRef = useRef<string | null>(null);
  const streamAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    aiCallMutedRef.current = aiCallMuted;
  }, [aiCallMuted]);

  useEffect(() => {
    sendingRef.current = sending;
  }, [sending]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    activeConvIdRef.current = activeConvId;
  }, [activeConvId]);

  const resizeTextarea = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    const minHeight = 48;
    const maxHeight = 220;
    const nextHeight = Math.min(Math.max(el.scrollHeight, minHeight), maxHeight);
    el.style.height = `${nextHeight}px`;
    el.style.overflowY = el.scrollHeight > maxHeight ? 'auto' : 'hidden';
  }, []);

  useEffect(() => {
    resizeTextarea();
  }, [input, resizeTextarea]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    let lastWidth = el.clientWidth;
    const observer = new ResizeObserver(() => {
      if (el.clientWidth !== lastWidth) {
        lastWidth = el.clientWidth;
        resizeTextarea();
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [resizeTextarea]);

  useEffect(() => {
    permissionsRef.current = permissions;
  }, [permissions]);

  useEffect(() => {
    liveScreenRef.current = liveScreenActive;
  }, [liveScreenActive]);

  // Apply custom cursor across Vortex Code immediately
  useEffect(() => {
    applyAppCursor(profile.cursorId);
  }, [profile.cursorId]);

  // If the user switches to a model without vision, automatically stop live screen share
  useEffect(() => {
    if (!profile.activeModelHasVision && liveScreenActive) {
      stopLiveScreenShare();
      setLiveScreenActive(false);
    }
  }, [liveScreenActive, profile.activeModelHasVision]);

  const showToast = useCallback((text: string, kind: 'info' | 'error' = 'info') => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      if (nextUser && !nextUser.emailVerified) {
        // Never allow unverified accounts into the workspace or floating panel
        setUser(null);
        setAuthReady(true);
        if (!isAuthFlowInProgress()) {
          void signOut(auth);
        }
        return;
      }
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsub;
  }, []);

  useEffect(() => {
    const handler = (e: Event) => {
      const custom = e as CustomEvent<boolean>;
      setAiCallMuted(Boolean(custom.detail));
    };
    window.addEventListener('vortex-ai-mute', handler);
    return () => window.removeEventListener('vortex-ai-mute', handler);
  }, []);

  const checkExtensionStatus = useCallback(() => {
    const desktop = window.vortexDesktop;
    if (!desktop?.isDesktop) return;
    desktop
      .getExtensionStatus()
      .then((s) => setExtensionConnected(Boolean(s.connected)))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const desktop = window.vortexDesktop;
    if (!desktop?.isDesktop) return;
    checkExtensionStatus();
    const timer = window.setInterval(checkExtensionStatus, 3000);
    const unsub = desktop.onExtensionStatusChange?.((status) => {
      setExtensionConnected(Boolean(status.connected));
    });
    return () => {
      window.clearInterval(timer);
      unsub?.();
    };
  }, [checkExtensionStatus]);

  useEffect(() => {
    const desktop = window.vortexDesktop;
    if (!desktop?.isDesktop || !user) {
      if (!user) setActionHistory([]);
      return;
    }
    if (desktop.getActionHistory) {
      desktop
        .getActionHistory()
        .then((list) => {
          if (Array.isArray(list)) setActionHistory(list);
        })
        .catch(() => {});
    }
    if (desktop.onActionHistoryUpdate) {
      return desktop.onActionHistoryUpdate((list) => {
        if (Array.isArray(list)) setActionHistory(list);
      });
    }
    return undefined;
  }, [user]);

  const refreshDesktopAiStudioStatus = useCallback(async () => {
    const desktop = window.vortexDesktop;
    if (!desktop?.isDesktop || !desktop.getAiStudioKeyStatus) return;
    try {
      const status = await desktop.getAiStudioKeyStatus();
      setDesktopAiStudioStatus(status);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!user) {
      setDesktopAiStudioStatus({ hasKey: false, verified: false, maskedKey: '', encryptionAvailable: true });
      setRecorderOpen(false);
      return;
    }
    void refreshDesktopAiStudioStatus();
  }, [refreshDesktopAiStudioStatus, user]);

  const handleVerifyDesktopAiStudioKey = useCallback(async (rawKey: string) => {
    const desktop = window.vortexDesktop;
    if (!desktop?.isDesktop || !desktop.verifyAndSaveAiStudioKey) {
      return { ok: false, error: 'Armazenamento seguro (safeStorage) disponível apenas no app desktop.' };
    }
    const res = await desktop.verifyAndSaveAiStudioKey(rawKey);
    if (res.ok) {
      setDesktopAiStudioStatus({
        hasKey: true,
        verified: true,
        maskedKey: res.maskedKey || '',
        encryptionAvailable: res.encryptionAvailable !== false,
      });
      showToast('Chave válida salva criptografada com safeStorage.');
    }
    return res;
  }, [showToast]);

  const handleRemoveDesktopAiStudioKey = useCallback(async () => {
    const desktop = window.vortexDesktop;
    if (desktop?.isDesktop && desktop.removeAiStudioKey) {
      await desktop.removeAiStudioKey();
    }
    setDesktopAiStudioStatus({
      hasKey: false,
      verified: false,
      maskedKey: '',
      encryptionAvailable: true,
    });
    showToast('Chave do Google AI Studio removida do safeStorage.');
  }, [showToast]);

  useEffect(() => {
    if (!authReady || !user) {
      setProfile(DEFAULT_PROFILE);
      setApiKeys({});
      setPermissions([]);
      setConversations([]);
      setActiveConvId(null);
      setMessages([]);
      stopLiveScreenShare();
      setLiveScreenActive(false);
      return;
    }

    let cancelled = false;
    setLoadingData(true);
    (async () => {
      try {
        const [profileRes, keysRes, permsRes, convsRes, cfgRes] = await Promise.allSettled([
          ensureUserProfile(user.uid, user.email || '', user.displayName || ''),
          loadApiKeys(user.uid),
          loadPermissions(user.uid),
          loadConversations(user.uid),
          loadSystemConfig(),
        ]);
        if (cancelled) return;

        if (profileRes.status === 'fulfilled') {
          setProfile(profileRes.value);
        }
        if (keysRes.status === 'fulfilled') {
          setApiKeys(keysRes.value);
          const restoredCount = Object.keys(keysRes.value).length;
          if (restoredCount > 0) {
            showToast(
              `Conta sincronizada: ${restoredCount} ${
                restoredCount === 1 ? 'chave de API recuperada' : 'chaves de API recuperadas'
              }.`
            );
          }
        }
        if (permsRes.status === 'fulfilled') {
          setPermissions(permsRes.value);
          permissionsRef.current = permsRes.value;
        }
        if (convsRes.status === 'fulfilled') {
          setConversations(convsRes.value);
          if (convsRes.value.length > 0) {
            setActiveConvId(convsRes.value[0].id);
          } else {
            setActiveConvId(null);
            setMessages([]);
          }
        }
        if (cfgRes.status === 'fulfilled') {
          setSystemConfig(cfgRes.value);
        }

        const firstFailure = [profileRes, keysRes, permsRes, convsRes].find(
          (r) => r.status === 'rejected'
        ) as PromiseRejectedResult | undefined;
        if (firstFailure) {
          showToast(
            firstFailure.reason instanceof Error
              ? firstFailure.reason.message
              : 'Alguns dados demoraram para sincronizar do Firebase.',
            'error'
          );
        }
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Erro ao carregar dados do Firebase.',
          'error'
        );
      } finally {
        if (!cancelled) setLoadingData(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authReady, user, showToast]);

  useEffect(() => {
    const desktop = window.vortexDesktop;
    if (!desktop?.isDesktop) return;
    if (desktop.setAuthState) {
      void desktop.setAuthState(Boolean(user));
    }
    if (!user) {
      void desktop.setFloatingPanel(false);
      return;
    }
    void desktop.setFloatingPanel(profile.floatingPanelEnabled);
    void desktop.setBackgroundMode(profile.runInBackground);
  }, [profile.floatingPanelEnabled, profile.runInBackground, user]);

  useEffect(() => {
    const desktop = window.vortexDesktop;
    if (!desktop?.isDesktop || !desktop.syncFloatingState || !user) return;
    desktop.syncFloatingState({
      hasVision: profile.activeModelHasVision,
      liveScreenActive,
    });
  }, [liveScreenActive, profile.activeModelHasVision, user]);

  useEffect(() => {
    if (!user || !activeConvId) {
      if (!sendingRef.current) setMessages([]);
      return;
    }
    if (skipNextLoadConvIdRef.current === activeConvId) {
      skipNextLoadConvIdRef.current = null;
      return;
    }
    if (sendingRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        const list = await loadMessages(user.uid, activeConvId);
        if (!cancelled && !sendingRef.current) setMessages(list);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Erro ao carregar mensagens.', 'error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, activeConvId, showToast]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const handleUpdateProfile = useCallback(
    async (partial: Partial<UserProfile>) => {
      if (!user) return;
      setProfile((prev) => ({ ...prev, ...partial }));
      try {
        await updateUserProfile(user.uid, partial);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Erro ao salvar preferência.', 'error');
      }
    },
    [showToast, user]
  );

  const handleApplyCursor = useCallback(
    async (cursorId: string, alsoWindows: boolean) => {
      applyAppCursor(cursorId);
      await handleUpdateProfile({ cursorId, cursorOnWindows: alsoWindows });

      if (alsoWindows && cursorId !== 'default') {
        if (window.vortexDesktop?.applyWindowsCursor) {
          try {
            const curBase64 = await buildWindowsCurBase64(cursorId);
            if (!curBase64) {
              showToast('Não foi possível gerar o arquivo .cur do cursor.', 'error');
              return;
            }
            const res = await window.vortexDesktop.applyWindowsCursor(curBase64, cursorId);
            if (res.ok) showToast('Cursor aplicado no aplicativo e no Windows!');
            else showToast(res.error || 'Erro ao aplicar cursor no Windows.', 'error');
          } catch (err) {
            showToast(err instanceof Error ? err.message : 'Falha ao aplicar cursor.', 'error');
          }
        } else {
          showToast('Cursor ativado no app e salvo! No Windows (.exe), será aplicado no seu PC.');
        }
      } else {
        showToast('Cursor atualizado no Vortex Code.');
      }
    },
    [handleUpdateProfile, showToast]
  );

  const handleRestoreWindowsCursor = useCallback(async () => {
    applyAppCursor('default');
    await handleUpdateProfile({ cursorId: 'default', cursorOnWindows: false });
    if (window.vortexDesktop?.restoreWindowsCursor) {
      await window.vortexDesktop.restoreWindowsCursor();
    }
    showToast('Cursor padrão restaurado.');
  }, [handleUpdateProfile, showToast]);

  const handleSaveApiKey = useCallback(
    async (
      providerId: ApiKeyProviderId,
      apiKey: string,
      items: Array<ProviderModelItem | ProviderVoiceItem>
    ) => {
      if (!user) return;
      const saved = await saveApiKeyRecord(user.uid, providerId, apiKey, items);
      setApiKeys((prev) => ({ ...prev, [providerId]: saved }));
    },
    [user]
  );

  const handleRemoveApiKey = useCallback(
    async (providerId: ApiKeyProviderId) => {
      if (!user) return;
      await removeApiKeyRecord(user.uid, providerId);
      setApiKeys((prev) => {
        const next = { ...prev };
        delete next[providerId];
        return next;
      });
    },
    [user]
  );

  const handleRevokePermission = useCallback(
    async (actionKey: string) => {
      if (!user) return;
      await deletePermissionRule(user.uid, actionKey);
      setPermissions((prev) => {
        const next = prev.filter((p) => p.actionKey !== actionKey);
        permissionsRef.current = next;
        return next;
      });
      showToast('Permissão permanente revogada.');
    },
    [showToast, user]
  );

  const handleToggleLiveScreen = useCallback(async () => {
    if (!profile.activeModelHasVision) {
      showToast('Bloqueado: escolha um modelo com visão para compartilhar a tela ao vivo.', 'error');
      return;
    }

    if (liveScreenActive) {
      stopLiveScreenShare();
      setLiveScreenActive(false);
      showToast('Visão de tela ao vivo desligada.');
      return;
    }

    const res = await startLiveScreenShare(() => {
      setLiveScreenActive(false);
    });
    if (!res.ok) {
      showToast(res.error || 'Não foi possível ativar a tela ao vivo.', 'error');
      return;
    }
    setLiveScreenActive(true);
    showToast('Câmera verde ativa! A IA agora vê sua tela ao vivo.');
  }, [liveScreenActive, profile.activeModelHasVision, showToast]);

  const normalizeExecutorActionClient = useCallback((action: VortexAction): (VortexAction & { type: DesktopExecutorActionType }) | null => {
    if (action.type === 'open_app') {
      return {
        ...action,
        type: 'open_app',
        payload: action.payload.trim(),
      };
    }
    if (
      action.type === 'lock_screen' ||
      (action.type === 'system_power' && /lock|bloq/i.test(action.payload || ''))
    ) {
      return {
        ...action,
        type: 'lock_screen',
        title: action.title || 'Bloquear tela do Windows',
        payload: 'lock',
      };
    }
    if (
      action.type === 'shutdown' ||
      (action.type === 'system_power' && /shutdown|deslig/i.test(action.payload || ''))
    ) {
      return {
        ...action,
        type: 'shutdown',
        title: action.title || 'Desligar o PC',
        payload: 'shutdown',
      };
    }
    if (
      action.type === 'restart' ||
      (action.type === 'system_power' && /restart|reinici/i.test(action.payload || ''))
    ) {
      return {
        ...action,
        type: 'restart',
        title: action.title || 'Reiniciar o PC',
        payload: 'restart',
      };
    }
    if (action.type === 'run_command' || action.type === 'powershell') {
      return {
        ...action,
        type: 'run_command',
        title: action.title || 'Executar comando PowerShell',
        payload: action.payload.trim(),
      };
    }
    return null;
  }, []);

  const stripLiveStreamingTokens = useCallback((raw: string): string => {
    let s = raw
      .replace(/<vortex_action\b[\s\S]*$/gi, '')
      .replace(/<\/vortex_action>/gi, '')
      .replace(/<\|(?:end|eot_id|im_end|start|assistant|begin_of_text)\|>/gi, '')
      .replace(/<\/s>/gi, '');
    const tailIdx = s.lastIndexOf('<');
    if (tailIdx !== -1 && s.length - tailIdx < 20) {
      const tail = s.slice(tailIdx).toLowerCase();
      const prefixes = [
        '<vortex_action>',
        '</vortex_action>',
        '<|end|>',
        '<|eot_id|>',
        '<|im_end|>',
        '<|start|>',
        '<|assistant|>',
        '<|begin_of_text|>',
      ];
      if (prefixes.some((p) => p.startsWith(tail))) {
        s = s.slice(0, tailIdx);
      }
    }
    return s.trimEnd();
  }, []);

  const sendActionFeedbackToAi = useCallback(
    async (
      convId: string,
      feedbackData: {
        action: VortexAction;
        statusLabel: string;
        ok: boolean;
        output?: string;
        error?: string;
        exitCode?: number | null;
        durationMs?: number;
      },
      fallbackSummary: string
    ) => {
      if (!user) return;
      const tempId = `fb_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const controller = new AbortController();
      streamAbortRef.current = controller;

      const placeholder: ChatMessage = {
        id: tempId,
        ownerId: user.uid,
        role: 'assistant',
        content: '',
        hasAttachment: false,
        attachmentName: '',
        actionStatus: 'none',
        actionType: '',
        actionTitle: '',
        actionPayload: '',
        streaming: true,
        liveStatus: 'Reportando resultado para a IA...',
        activityLog: ['Reportando resultado para a IA...'],
      };
      setMessages((prev) => [...prev, placeholder]);

      const reportText = [
        '[RESULTADO DA EXECUÇÃO NO PC]',
        `Ação: ${feedbackData.action.type}`,
        `Alvo/Comando: ${feedbackData.action.payload}`,
        `Status: ${feedbackData.statusLabel}`,
        feedbackData.exitCode !== undefined && feedbackData.exitCode !== null
          ? `Código de saída: ${feedbackData.exitCode}`
          : '',
        typeof feedbackData.durationMs === 'number'
          ? `Duração: ${feedbackData.durationMs}ms`
          : '',
        feedbackData.output ? `Saída:\n${feedbackData.output.slice(0, 3500)}` : '',
        feedbackData.error ? `Erro:\n${feedbackData.error.slice(0, 1500)}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      let finalText = '';
      try {
        const activeKey =
          profile.activeProvider === 'free_gemini'
            ? apiKeys.gemini_voice?.apiKey || ''
            : apiKeys[profile.activeProvider as ApiKeyProviderId]?.apiKey || '';

        const recent = messagesRef.current
          .filter((m) => !m.streaming)
          .slice(-8)
          .map((m) => ({ role: m.role, content: m.content }));

        const res = await fetch('/api/ai/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            provider: profile.activeProvider,
            model: profile.activeModel,
            apiKey: activeKey,
            voiceMode: false,
            isActionFeedback: true,
            messages: [...recent, { role: 'user', content: reportText }],
          }),
        });

        if (res.ok && res.body) {
          const reader = res.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          while (true) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            let sepIdx: number;
            while ((sepIdx = buffer.indexOf('\n\n')) !== -1) {
              const block = buffer.slice(0, sepIdx);
              buffer = buffer.slice(sepIdx + 2);
              let evName = 'message';
              let dataRaw = '';
              for (const line of block.split('\n')) {
                if (line.startsWith('event:')) evName = line.slice(6).trim();
                else if (line.startsWith('data:')) dataRaw += line.slice(5).trim();
              }
              if (!dataRaw) continue;
              try {
                const payload = JSON.parse(dataRaw) as Record<string, unknown>;
                if (evName === 'delta' && typeof payload.text === 'string') {
                  finalText += payload.text;
                  const clean = stripLiveStreamingTokens(finalText);
                  setMessages((prev) =>
                    prev.map((m) => (m.id === tempId ? { ...m, content: clean } : m))
                  );
                } else if (evName === 'done' && typeof payload.text === 'string' && payload.text.trim()) {
                  finalText = payload.text;
                }
              } catch {
                // ignore malformed SSE block
              }
            }
          }
        }
      } catch {
        // Fallback cleanly to factual execution summary
      } finally {
        if (streamAbortRef.current === controller) streamAbortRef.current = null;
      }

      const contentToSave = stripLiveStreamingTokens(finalText) || fallbackSummary;
      const savedMsg = await appendMessage(user.uid, convId, {
        role: 'assistant',
        content: contentToSave,
        actionStatus: 'none',
      });
      setMessages((prev) => prev.map((m) => (m.id === tempId ? savedMsg : m)));
    },
    [apiKeys, profile.activeModel, profile.activeProvider, stripLiveStreamingTokens, user]
  );

  const runExecutorDesktopAction = useCallback(
    async (
      convId: string,
      messageId: string,
      action: VortexAction & { type: DesktopExecutorActionType },
      options: { confirmationId?: string; confirmed?: boolean; sourceMeta?: ActionSourceMeta }
    ) => {
      if (!user) return;
      const desktop = window.vortexDesktop;
      if (!desktop?.isDesktop || !desktop.executeAction) {
        const msg =
          action.type === 'open_app'
            ? `Ação desktop indisponível no navegador. Abra o Vortex Code instalado no Windows (.exe) para abrir "${action.payload}", senhor.`
            : action.type === 'lock_screen'
              ? 'Bloquear a tela funciona somente no aplicativo desktop Vortex Code para Windows (.exe), senhor.'
              : action.type === 'shutdown'
                ? 'Desligar o PC funciona somente no aplicativo desktop Vortex Code para Windows (.exe), senhor.'
                : action.type === 'restart'
                  ? 'Reiniciar o PC funciona somente no aplicativo desktop Vortex Code para Windows (.exe), senhor.'
                  : 'Comandos PowerShell rodam somente no aplicativo desktop Vortex Code para Windows (.exe), senhor.';
        await updateMessageActionStatus(user.uid, convId, messageId, 'blocked');
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, actionStatus: 'blocked' } : m))
        );
        const infoMsg = await appendMessage(user.uid, convId, {
          role: 'assistant',
          content: msg,
          actionStatus: 'none',
        });
        setMessages((prev) => [...prev, infoMsg]);
        return;
      }

      await updateMessageActionStatus(user.uid, convId, messageId, 'running');
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, actionStatus: 'running' } : m))
      );
      setRunningActionId(options.confirmationId || 'pending');

      try {
        const execRes = await desktop.executeAction({
          action,
          confirmationId: options.confirmationId,
          confirmed: options.confirmed,
          sourceMeta: options.sourceMeta,
        });

        const finalStatus: ChatMessage['actionStatus'] = execRes.blocked
          ? 'blocked'
          : execRes.stopped
            ? 'stopped'
            : execRes.ok
              ? 'executed'
              : 'failed';

        await updateMessageActionStatus(user.uid, convId, messageId, finalStatus);
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, actionStatus: finalStatus } : m))
        );

        const statusLabel = execRes.blocked
          ? 'bloqueado por segurança'
          : execRes.stopped
            ? 'interrompido pelo usuário'
            : execRes.ok
              ? 'sucesso'
              : 'erro';

        const fallbackSummary = execRes.blocked
          ? execRes.error || 'Ação bloqueada por segurança, senhor.'
          : execRes.stopped
            ? 'Execução interrompida conforme solicitado, senhor.'
            : execRes.ok
              ? execRes.output
                ? `Ação concluída com sucesso, senhor.\n\n\`\`\`text\n${execRes.output.slice(0, 3000)}\n\`\`\``
                : `Ação **${action.title}** concluída com sucesso, senhor.`
              : `A ação **${action.title}** falhou: ${execRes.error || 'erro desconhecido'}.`;

        await sendActionFeedbackToAi(
          convId,
          {
            action,
            statusLabel,
            ok: execRes.ok,
            output: execRes.output,
            error: execRes.error,
            exitCode: execRes.exitCode,
            durationMs: execRes.durationMs,
          },
          fallbackSummary
        );
      } catch (err) {
        const errText = err instanceof Error ? err.message : 'Erro ao executar ação no PC.';
        await updateMessageActionStatus(user.uid, convId, messageId, 'failed');
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, actionStatus: 'failed' } : m))
        );
        const failMsg = await appendMessage(user.uid, convId, {
          role: 'assistant',
          content: `Não consegui executar **${action.title}**: ${errText}`,
          actionStatus: 'none',
        });
        setMessages((prev) => [...prev, failMsg]);
      } finally {
        setRunningActionId(null);
      }
    },
    [sendActionFeedbackToAi, user]
  );

  const handleStopEverything = useCallback(async () => {
    let didStop = false;
    if (streamAbortRef.current) {
      streamAbortRef.current.abort();
      streamAbortRef.current = null;
      didStop = true;
    }
    const desktop = window.vortexDesktop;
    if (desktop?.isDesktop && desktop.stopAction && runningActionId) {
      try {
        const res = await desktop.stopAction(runningActionId === 'pending' ? undefined : runningActionId);
        if (res.stoppedCount > 0) didStop = true;
      } catch {
        // ignore
      }
    }
    if (didStop) {
      showToast('Execução interrompida, senhor.');
    }
  }, [runningActionId, showToast]);

  const handleStopSingleAction = useCallback(
    async (actionId: string) => {
      const desktop = window.vortexDesktop;
      if (!desktop?.isDesktop || !desktop.stopAction) return;
      try {
        await desktop.stopAction(actionId);
        showToast('Comando interrompido, senhor.');
      } catch {
        showToast('Não foi possível interromper o comando.', 'error');
      }
    },
    [showToast]
  );

  const handleClearActionHistory = useCallback(async () => {
    const desktop = window.vortexDesktop;
    if (desktop?.isDesktop && desktop.clearActionHistory) {
      await desktop.clearActionHistory();
    } else {
      setActionHistory([]);
    }
    showToast('Histórico de ações limpo.');
  }, [showToast]);

  const runActionAndRecord = useCallback(
    async (
      convId: string,
      messageId: string,
      action: VortexAction,
      statusTag: 'allowed_once' | 'allowed_always'
    ) => {
      if (!user) return;
      if (action.type === 'spotify_play' || action.type === 'youtube_play') {
        await updateMessageActionStatus(user.uid, convId, messageId, 'running');
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, actionStatus: 'running' } : m))
        );
      }
      const result = await executeVortexAction(action);
      if (result.ok && result.fallbackFrom === 'spotify' && result.source === 'youtube') {
        showToast('Spotify não conseguiu dar play — tocando no YouTube pela extensão.');
      } else if (
        !result.ok &&
        (action.type === 'spotify_play' || action.type === 'youtube_play') &&
        /extens[aã]o|conectad/i.test(result.summary)
      ) {
        showToast('Extensão desconectada. Abra Configurações → Extensão para instalar.', 'error');
      }
      const finalStatus = result.ok ? 'executed' : 'failed';
      await updateMessageActionStatus(user.uid, convId, messageId, finalStatus);
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, actionStatus: finalStatus } : m))
      );

      await sendActionFeedbackToAi(
        convId,
        {
          action,
          statusLabel: result.ok ? 'sucesso' : 'erro',
          ok: result.ok,
          output: result.ok ? result.summary : '',
          error: result.ok ? '' : result.summary,
        },
        result.summary
      );

      if (statusTag === 'allowed_always') {
        showToast(`"${action.title}" salvo como Permitir para sempre.`);
      }
      return result;
    },
    [sendActionFeedbackToAi, showToast, user]
  );

  const handlePermissionDecision = useCallback(
    async (decision: 'always' | 'once' | 'deny', reason?: string) => {
      if (!pendingPermission || !user) return;
      const { action, convId, messageId, confirmationId, sourceMeta } = pendingPermission;
      setPendingPermission(null);

      const normalized = normalizeExecutorActionClient(action);

      if (decision === 'deny') {
        const cancelReason = reason || 'Cancelado pelo senhor.';
        if (confirmationId && window.vortexDesktop?.cancelPendingAction) {
          await window.vortexDesktop.cancelPendingAction(confirmationId, cancelReason);
        }
        await updateMessageActionStatus(user.uid, convId, messageId, 'denied');
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, actionStatus: 'denied' } : m))
        );
        await sendActionFeedbackToAi(
          convId,
          {
            action,
            statusLabel: 'cancelado pelo usuário',
            ok: false,
            error: cancelReason,
          },
          `Entendido, senhor. ${cancelReason} (${action.title})`
        );
        return;
      }

      if (
        normalized &&
        (normalized.type === 'run_command' ||
          normalized.type === 'shutdown' ||
          normalized.type === 'restart')
      ) {
        await runExecutorDesktopAction(convId, messageId, normalized, {
          confirmationId,
          confirmed: true,
          sourceMeta,
        });
        return;
      }

      if (decision === 'always') {
        const rule = await savePermanentPermission(
          user.uid,
          action.type,
          ACTION_LABELS[action.type] || action.title
        );
        setPermissions((prev) => {
          const next = prev.some((p) => p.actionKey === rule.actionKey) ? prev : [...prev, rule];
          permissionsRef.current = next;
          return next;
        });
        await runActionAndRecord(convId, messageId, action, 'allowed_always');
        return;
      }

      await runActionAndRecord(convId, messageId, action, 'allowed_once');
    },
    [
      normalizeExecutorActionClient,
      pendingPermission,
      runActionAndRecord,
      runExecutorDesktopAction,
      sendActionFeedbackToAi,
      user,
    ]
  );

  const sendMessageCore = useCallback(
    async (rawText: string, options?: { voiceMode?: boolean }) => {
      if (!user || sendingRef.current) return;
      const isVoiceMode = Boolean(options?.voiceMode);
      const text = rawText.trim();
      const uploadedAttachment = isVoiceMode ? null : attachment;
      let currentAttachment = uploadedAttachment;
      const hasUploadedFile = Boolean(uploadedAttachment);

      if (!text && !currentAttachment && !(liveScreenRef.current && profile.activeModelHasVision)) {
        return;
      }

      // Lock synchronously BEFORE any await to prevent double-submit / double API calls!
      sendingRef.current = true;
      setSending(true);
      const abortController = new AbortController();
      streamAbortRef.current = abortController;
      if (!isVoiceMode) {
        setInput('');
        setAttachment(null);
      }
      setCallLiveStatus(isVoiceMode ? 'Processando fala rapidamente...' : 'Analisando o pedido...');
      if (isVoiceMode) setLastSpokenReply('');

      const tempUserId = `user_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const tempAssistantId = `stream_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

      try {
        // If Live Screen Share (green camera) is active and model supports vision, grab the live frame automatically!
        if (!currentAttachment && liveScreenRef.current && profile.activeModelHasVision) {
          const liveFrame = await grabLiveScreenFrame();
          if (liveFrame.ok && liveFrame.base64) {
            currentAttachment = {
              name: 'tela-ao-vivo.jpg',
              mimeType: 'image/jpeg',
              kind: 'image',
              base64: liveFrame.base64,
              dataUrl: liveFrame.dataUrl,
            };
          }
        }

        if (!text && !currentAttachment) {
          return;
        }

        const userText =
          text || `Analise o anexo "${currentAttachment?.name || 'arquivo'}", senhor.`;

        const optimisticUserMsg: ChatMessage = {
          id: tempUserId,
          ownerId: user.uid,
          role: 'user',
          content: userText,
          hasAttachment: Boolean(currentAttachment),
          attachmentName: currentAttachment?.name || '',
          actionStatus: 'none',
          actionType: '',
          actionTitle: '',
          actionPayload: '',
          localImagePreview:
            currentAttachment?.kind === 'image' ? currentAttachment.dataUrl : undefined,
        };

        const priorHistory = messagesRef.current.filter((m) => !m.streaming);
        const historySnapshot = [...priorHistory, optimisticUserMsg];

        const initialStatus = isVoiceMode
          ? 'Processando fala rapidamente...'
          : 'Analisando o pedido do senhor...';

        const placeholderMsg: ChatMessage = {
          id: tempAssistantId,
          ownerId: user.uid,
          role: 'assistant',
          content: '',
          hasAttachment: false,
          attachmentName: '',
          actionStatus: 'none',
          actionType: '',
          actionTitle: '',
          actionPayload: '',
          streaming: true,
          liveStatus: initialStatus,
          activityLog: [initialStatus],
          thoughtSummary: '',
          sources: [],
        };

        // Show user message + live placeholder INSTANTLY (0ms) and update ref synchronously
        messagesRef.current = historySnapshot;
        setMessages([...historySnapshot, placeholderMsg]);

        const activeKey =
          profile.activeProvider === 'free_gemini'
            ? apiKeys.gemini_voice?.apiKey || ''
            : apiKeys[profile.activeProvider as ApiKeyProviderId]?.apiKey || '';

        // Persist conversation + user message in PARALLEL with starting the AI stream (huge speed boost!)
        const persistUserPromise = (async () => {
          let targetConvId = activeConvIdRef.current;
          if (!targetConvId) {
            const title = (text || currentAttachment?.name || 'Nova conversa').slice(0, 48);
            const created = await createConversation(
              user.uid,
              title,
              profile.activeProvider,
              profile.activeModel
            );
            targetConvId = created.id;
            skipNextLoadConvIdRef.current = targetConvId;
            activeConvIdRef.current = targetConvId;
            setConversations((prev) => [created, ...prev]);
            setActiveConvId(targetConvId);
          }

          const savedUser = await appendMessage(user.uid, targetConvId, {
            role: 'user',
            content: userText,
            hasAttachment: Boolean(currentAttachment),
            attachmentName: currentAttachment?.name || '',
            localImagePreview:
              currentAttachment?.kind === 'image' ? currentAttachment.dataUrl : undefined,
          });

          setMessages((prev) => prev.map((m) => (m.id === tempUserId ? savedUser : m)));
          messagesRef.current = messagesRef.current.map((m) =>
            m.id === tempUserId ? savedUser : m
          );
          return targetConvId;
        })();

        const res = await fetch('/api/ai/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: abortController.signal,
          body: JSON.stringify({
            provider: profile.activeProvider,
            model: profile.activeModel,
            apiKey: activeKey,
            voiceMode: isVoiceMode,
            messages: historySnapshot.slice(-10).map((m) => ({ role: m.role, content: m.content })),
            attachment: currentAttachment
              ? {
                  name: currentAttachment.name,
                  mimeType: currentAttachment.mimeType,
                  kind: currentAttachment.kind,
                  base64: currentAttachment.base64 || '',
                  textContent: currentAttachment.textContent || '',
                }
              : undefined,
          }),
        });

        const convId = await persistUserPromise;

        if (!res.ok || !res.body) {
          throw new Error(`Falha na conexão com o servidor (HTTP ${res.status}).`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let streamedText = '';
        let finalThought = '';
        let finalSources: Array<{ url: string; title?: string }> = [];
        let finalActivityLog: string[] = placeholderMsg.activityLog ? [...placeholderMsg.activityLog] : [];
        let finalAction: VortexAction | null = null;
        let finalSourceMeta: ActionSourceMeta = { tainted: false, reasons: [] };
        let streamError = '';

        const updatePlaceholder = (patch: Partial<ChatMessage>) => {
          setMessages((prev) => prev.map((m) => (m.id === tempAssistantId ? { ...m, ...patch } : m)));
        };

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });

          let sepIdx: number;
          while ((sepIdx = buffer.indexOf('\n\n')) !== -1) {
            const rawBlock = buffer.slice(0, sepIdx);
            buffer = buffer.slice(sepIdx + 2);
            const lines = rawBlock.split('\n');
            let eventName = 'message';
            let dataRaw = '';
            for (const line of lines) {
              if (line.startsWith('event:')) eventName = line.slice(6).trim();
              else if (line.startsWith('data:')) dataRaw += line.slice(5).trim();
            }
            if (!dataRaw) continue;
            let payload: Record<string, unknown>;
            try {
              payload = JSON.parse(dataRaw) as Record<string, unknown>;
            } catch {
              continue;
            }

            if (eventName === 'status') {
              const label = String(payload.label || 'Processando...');
              if (!finalActivityLog.includes(label)) {
                finalActivityLog = [...finalActivityLog, label];
              }
              setCallLiveStatus(label);
              updatePlaceholder({ liveStatus: label, activityLog: finalActivityLog });
            } else if (eventName === 'thought') {
              const chunk = String(payload.text || '');
              if (chunk) {
                finalThought += chunk;
                updatePlaceholder({ thoughtSummary: finalThought });
              }
            } else if (eventName === 'delta') {
              const chunk = String(payload.text || '');
              if (chunk) {
                streamedText += chunk;
                const displayClean = stripLiveStreamingTokens(streamedText);
                if (isVoiceMode) setLastSpokenReply(displayClean);
                updatePlaceholder({ content: displayClean });
              }
            } else if (eventName === 'sources') {
              const srcs = Array.isArray(payload.sources)
                ? (payload.sources as Array<{ url: string; title?: string }>)
                : [];
              if (srcs.length > 0) {
                finalSources = srcs;
                updatePlaceholder({ sources: finalSources });
              }
            } else if (eventName === 'error') {
              streamError = String(payload.error || 'Erro ao conversar com o modelo.');
            } else if (eventName === 'done') {
              if (typeof payload.text === 'string' && payload.text.trim()) {
                streamedText = payload.text;
              }
              if (payload.action) {
                finalAction = payload.action as VortexAction;
              }
              if (payload.sourceMeta && typeof payload.sourceMeta === 'object') {
                const sm = payload.sourceMeta as { tainted?: boolean; reasons?: unknown };
                finalSourceMeta = {
                  tainted: Boolean(sm.tainted),
                  reasons: Array.isArray(sm.reasons) ? sm.reasons.map(String) : [],
                };
              }
              if (Array.isArray(payload.sources)) {
                finalSources = payload.sources as Array<{ url: string; title?: string }>;
              }
              if (Array.isArray(payload.activityLog)) {
                finalActivityLog = payload.activityLog as string[];
              }
              if (typeof payload.thoughtSummary === 'string' && payload.thoughtSummary.trim()) {
                finalThought = payload.thoughtSummary;
              }
            }
          }
        }

        if (streamError && !streamedText) {
          const errMsg = await appendMessage(user.uid, convId, {
            role: 'assistant',
            content: `Não consegui responder agora, senhor: ${streamError}`,
          });
          setMessages((prev) => prev.map((m) => (m.id === tempAssistantId ? errMsg : m)));
          showToast(streamError, 'error');
          if (isVoiceMode && !aiCallMutedRef.current) {
            void speakText({
              text: `Desculpe senhor, tive um erro ao responder: ${streamError}`,
              provider: profile.voiceProvider,
              apiKey:
                profile.voiceProvider === 'browser'
                  ? ''
                  : apiKeys[profile.voiceProvider as ApiKeyProviderId]?.apiKey || '',
              voiceId: profile.voiceId,
              onStart: () => setIsAiSpeaking(true),
              onAudioLevel: (lvl) => setAiAudioLevel(lvl),
              onEnd: () => {
                setIsAiSpeaking(false);
                setAiAudioLevel(0);
              },
            });
          }
          return;
        }

        const aiText = streamedText.trim() || 'Pronto, senhor.';
        if (isVoiceMode) setLastSpokenReply(aiText);

        // Start TTS IMMEDIATELY on voice mode without waiting for Firestore round-trip!
        if (isVoiceMode && !aiCallMutedRef.current) {
          setCallLiveStatus('Gerando voz...');
          const voiceKey =
            profile.voiceProvider === 'browser'
              ? ''
              : apiKeys[profile.voiceProvider as ApiKeyProviderId]?.apiKey || '';
          void speakText({
            text: aiText,
            provider: profile.voiceProvider,
            apiKey: voiceKey,
            voiceId: profile.voiceId,
            onStart: () => {
              setIsAiSpeaking(true);
              setSpeakingMsgId(tempAssistantId);
              setCallLiveStatus('Vortex Code falando...');
            },
            onAudioLevel: (lvl) => setAiAudioLevel(lvl),
            onEnd: () => {
              setIsAiSpeaking(false);
              setAiAudioLevel(0);
              setSpeakingMsgId((prev) => (prev === tempAssistantId ? null : prev));
              setCallLiveStatus('');
            },
            onError: (msg) => showToast(msg, 'error'),
          });
        }

        const aiMsg = await appendMessage(user.uid, convId, {
          role: 'assistant',
          content: aiText,
          action: finalAction,
          actionStatus: finalAction ? 'pending' : 'none',
        });

        const enrichedMsg: ChatMessage = {
          ...aiMsg,
          streaming: false,
          liveStatus: '',
          sources: finalSources,
          activityLog: finalActivityLog,
          thoughtSummary: finalThought,
        };

        setMessages((prev) => prev.map((m) => (m.id === tempAssistantId ? enrichedMsg : m)));
        setSpeakingMsgId((prev) => (prev === tempAssistantId ? aiMsg.id : prev));

        void touchConversation(user.uid, convId, {
          provider: profile.activeProvider,
          model: profile.activeModel,
        });

        // Compute strict untrusted-source metadata (pages or files read by AI NEVER trigger PC actions)
        const combinedReasons = [...finalSourceMeta.reasons];
        if (hasUploadedFile && !combinedReasons.some((r) => r.toLowerCase().includes('arquivo'))) {
          combinedReasons.push(`Arquivo anexado (${uploadedAttachment?.name || 'arquivo'})`);
        }
        if (finalSources.length > 0 && !combinedReasons.some((r) => r.toLowerCase().includes('página') || r.toLowerCase().includes('pagina'))) {
          combinedReasons.push('Página da web consultada pela IA');
        }
        const effectiveSourceMeta: ActionSourceMeta = {
          tainted: finalSourceMeta.tainted || hasUploadedFile || finalSources.length > 0,
          reasons: combinedReasons,
        };

        if (finalAction) {
          const execAction = normalizeExecutorActionClient(finalAction);

          if (execAction) {
            if (effectiveSourceMeta.tainted) {
              // Blocked by security: log in main-process history & tell the AI
              if (window.vortexDesktop?.isDesktop && window.vortexDesktop.prepareAction) {
                await window.vortexDesktop.prepareAction({
                  action: execAction,
                  sourceMeta: effectiveSourceMeta,
                });
              }
              await updateMessageActionStatus(user.uid, convId, aiMsg.id, 'blocked');
              setMessages((prev) =>
                prev.map((m) => (m.id === aiMsg.id ? { ...m, actionStatus: 'blocked' } : m))
              );
              const reasonText = effectiveSourceMeta.reasons.join(', ') || 'página ou arquivo lido pela IA';
              const blockedSummary = `Ação **${execAction.title}** bloqueada por segurança: o Vortex Code nunca executa ações originadas de ${reasonText}.`;
              await sendActionFeedbackToAi(
                convId,
                {
                  action: execAction,
                  statusLabel: 'bloqueado por segurança',
                  ok: false,
                  error: blockedSummary,
                },
                blockedSummary
              );
            } else if (!window.vortexDesktop?.isDesktop) {
              // Desktop-only: never run on web preview
              await updateMessageActionStatus(user.uid, convId, aiMsg.id, 'blocked');
              setMessages((prev) =>
                prev.map((m) => (m.id === aiMsg.id ? { ...m, actionStatus: 'blocked' } : m))
              );
              const desktopOnlyMsg = await appendMessage(user.uid, convId, {
                role: 'assistant',
                content: `Ação **${execAction.title}** disponível somente na versão desktop Windows (.exe), senhor.`,
                actionStatus: 'none',
              });
              setMessages((prev) => [...prev, desktopOnlyMsg]);
            } else if (execAction.type === 'open_app' || execAction.type === 'lock_screen') {
              // Requirement #3: open_app and lock_screen execute DIRECTLY without confirmation!
              setCallLiveStatus(`Executando: ${execAction.title}`);
              await runExecutorDesktopAction(convId, aiMsg.id, execAction, {
                sourceMeta: effectiveSourceMeta,
              });
            } else {
              // run_command, shutdown, and restart ALWAYS require explicit confirmation (30s countdown for power actions)
              const prep = window.vortexDesktop.prepareAction
                ? await window.vortexDesktop.prepareAction({
                    action: execAction,
                    sourceMeta: effectiveSourceMeta,
                  })
                : { ok: true, confirmationId: undefined };

              if (!prep.ok && prep.blocked) {
                await updateMessageActionStatus(user.uid, convId, aiMsg.id, 'blocked');
                setMessages((prev) =>
                  prev.map((m) => (m.id === aiMsg.id ? { ...m, actionStatus: 'blocked' } : m))
                );
              } else {
                setPendingPermission({
                  action: execAction,
                  convId,
                  messageId: aiMsg.id,
                  confirmationId: prep.confirmationId,
                  sourceMeta: effectiveSourceMeta,
                });
              }
            }
          } else {
            // Other actions (open_url, youtube_play, spotify_play, close_app, etc.)
            const isDirectMusic =
              window.vortexDesktop?.isDesktop &&
              (finalAction!.type === 'spotify_play' || finalAction!.type === 'youtube_play');
            const hasAlways = permissionsRef.current.some(
              (p) => p.actionKey === finalAction!.type && p.decision === 'always'
            );
            if (effectiveSourceMeta.tainted) {
              await updateMessageActionStatus(user.uid, convId, aiMsg.id, 'blocked');
              setMessages((prev) =>
                prev.map((m) => (m.id === aiMsg.id ? { ...m, actionStatus: 'blocked' } : m))
              );
            } else if (isDirectMusic || hasAlways) {
              setCallLiveStatus(
                isDirectMusic ? `Iniciando: ${finalAction.title}` : `Executando: ${finalAction.title}`
              );
              await runActionAndRecord(convId, aiMsg.id, finalAction, 'allowed_always');
            } else {
              setPendingPermission({
                action: finalAction,
                convId,
                messageId: aiMsg.id,
                sourceMeta: effectiveSourceMeta,
              });
            }
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId
                ? {
                    ...m,
                    streaming: false,
                    liveStatus: '',
                    content: stripLiveStreamingTokens(m.content) || 'Resposta interrompida, senhor.',
                  }
                : m
            )
          );
          setCallLiveStatus('');
        } else {
          const msg = err instanceof Error ? err.message : 'Erro ao enviar mensagem.';
          setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId));
          showToast(msg, 'error');
          setCallLiveStatus('');
        }
      } finally {
        if (streamAbortRef.current === abortController) streamAbortRef.current = null;
        sendingRef.current = false;
        setSending(false);
      }
    },
    [
      apiKeys,
      attachment,
      normalizeExecutorActionClient,
      profile.activeModel,
      profile.activeModelHasVision,
      profile.activeProvider,
      profile.voiceId,
      profile.voiceProvider,
      runActionAndRecord,
      runExecutorDesktopAction,
      sendActionFeedbackToAi,
      showToast,
      stripLiveStreamingTokens,
      user,
    ]
  );

  const handleVoiceCallClose = useCallback(() => {
    stopSpeaking();
    setIsAiSpeaking(false);
    setAiAudioLevel(0);
    setSpeakingMsgId(null);
    setCallLiveStatus('');
    setLastSpokenReply('');
    setVoiceCallOpen(false);
  }, []);

  const handleVoiceCallSend = useCallback(
    (transcript: string) => sendMessageCore(transcript, { voiceMode: true }),
    [sendMessageCore]
  );

  const handleStopAiAudio = useCallback(() => {
    setIsAiSpeaking(false);
    setAiAudioLevel(0);
    setSpeakingMsgId(null);
  }, []);

  // Listen to native Electron floating bar actions
  useEffect(() => {
    const desktop = window.vortexDesktop;
    if (!desktop?.onQuickAction || !user) return;
    return desktop.onQuickAction((action) => {
      if (action === 'mic') {
        setVoiceCallOpen(true);
      } else if (action === 'screenshot') {
        void handleToggleLiveScreen();
      } else if (action === 'close_floating') {
        void handleUpdateProfile({ floatingPanelEnabled: false });
      }
    });
  }, [handleToggleLiveScreen, handleUpdateProfile, user]);

  // Unified Image + File (PDF, code, text, CSV, JSON) upload handler
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.type.startsWith('image/')) {
      if (!profile.activeModelHasVision) {
        showToast('Aviso: este modelo não possui visão para analisar imagens.', 'error');
      }
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const base64 = dataUrl.split(',')[1] || '';
        setAttachment({
          name: file.name,
          mimeType: file.type,
          kind: 'image',
          base64,
          dataUrl,
        });
      };
      reader.readAsDataURL(file);
    } else if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result || '');
        const base64 = dataUrl.split(',')[1] || '';
        setAttachment({
          name: file.name,
          mimeType: 'application/pdf',
          kind: 'pdf',
          base64,
        });
      };
      reader.readAsDataURL(file);
    } else {
      const reader = new FileReader();
      reader.onload = () => {
        setAttachment({
          name: file.name,
          mimeType: file.type || 'text/plain',
          kind: 'text',
          textContent: String(reader.result || '').slice(0, 500000),
        });
      };
      reader.readAsText(file);
    }

    e.target.value = '';
  };

  const handleCopyAssistant = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedMsgId(id);
      window.setTimeout(() => setCopiedMsgId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      showToast('Não foi possível copiar o texto.', 'error');
    }
  };

  const handleListenMessage = useCallback(
    (msg: ChatMessage) => {
      unlockAudioOutput();
      if (speakingMsgId === msg.id) {
        stopSpeaking();
        setSpeakingMsgId(null);
        setIsAiSpeaking(false);
        setAiAudioLevel(0);
        return;
      }
      const voiceKey =
        profile.voiceProvider === 'browser'
          ? ''
          : apiKeys[profile.voiceProvider as ApiKeyProviderId]?.apiKey || '';
      void speakText({
        text: msg.content,
        provider: profile.voiceProvider,
        apiKey: voiceKey,
        voiceId: profile.voiceId,
        onStart: () => {
          setSpeakingMsgId(msg.id);
          setIsAiSpeaking(true);
        },
        onAudioLevel: (lvl) => setAiAudioLevel(lvl),
        onEnd: () => {
          setSpeakingMsgId((prev) => (prev === msg.id ? null : prev));
          setIsAiSpeaking(false);
          setAiAudioLevel(0);
        },
        onError: (errText) => showToast(errText, 'error'),
      });
    },
    [apiKeys, profile.voiceId, profile.voiceProvider, showToast, speakingMsgId]
  );

  const toggleDictation = () => {
    if (isDesktopElectron()) {
      if (recorderOpen) {
        setRecorderOpen(false);
        return;
      }
      if (!apiKeys.groq?.apiKey && !apiKeys.gemini_voice?.apiKey && !desktopAiStudioStatus.hasKey) {
        showToast(
          'Valide sua chave do Google AI Studio (ou Groq) em Configurações → Modelos gratuitos para transcrever áudio.',
          'error'
        );
        setSettingsTab('free');
        setSettingsOpen(true);
        return;
      }
      dictBaseInputRef.current = input;
      setRecorderOpen(true);
      return;
    }

    if (dictating) {
      dictRecRef.current?.stop();
      setDictating(false);
      return;
    }
    const rec = createSpeechRecognizer({
      continuous: true,
      onTranscript: (t) => {
        const prefix = dictBaseInputRef.current.trim();
        setInput(prefix ? `${prefix} ${t}` : t);
      },
      onError: (msg) => {
        showToast(msg, 'error');
        setDictating(false);
      },
      onEnd: () => setDictating(false),
    });
    if (!rec) {
      showToast('Use Chrome, Edge ou Opera GX para ditado por voz.', 'error');
      return;
    }
    dictBaseInputRef.current = input;
    dictRecRef.current = rec;
    setDictating(true);
    try {
      rec.start();
    } catch {
      setDictating(false);
    }
  };

  const handleNewChat = () => {
    setActiveConvId(null);
    setMessages([]);
    setSidebarOpen(false);
  };

  const handleDeleteConv = async (e: React.MouseEvent, convId: string) => {
    e.stopPropagation();
    if (!user) return;
    await deleteConversation(user.uid, convId);
    setConversations((prev) => prev.filter((c) => c.id !== convId));
    if (activeConvId === convId) {
      setActiveConvId(null);
      setMessages([]);
    }
  };

  const handleResetFloatingPos = (preset: 'top' | 'center') => {
    const x = Math.max(20, Math.round(window.innerWidth / 2 - 90));
    const y = preset === 'top' ? 18 : Math.max(80, Math.round(window.innerHeight / 2 - 28));
    void handleUpdateProfile({ floatingPanelEnabled: true, floatingPanelX: x, floatingPanelY: y });
  };

  if (!splashDone || !authReady) {
    return (
      <SplashScreen
        ready={authReady}
        onFinished={() => setSplashDone(true)}
      />
    );
  }

  if (!termsAccepted) {
    return <WelcomeTermsScreen onAccept={() => setTermsAccepted(true)} />;
  }

  if (!user) {
    return <AuthScreen />;
  }

  const isAdmin = (user.email || '').toLowerCase() === ADMIN_EMAIL;
  const activeConv = conversations.find((c) => c.id === activeConvId);
  const providerDisplay =
    profile.activeProvider === 'free_gemini'
      ? 'Gratuito'
      : profile.activeProvider === 'openai'
        ? 'ChatGPT'
        : profile.activeProvider === 'xai'
          ? 'Grok'
          : profile.activeProvider === 'anthropic'
            ? 'Claude'
            : profile.activeProvider === 'groq'
              ? 'Groq'
              : 'OpenRouter';

  return (
    <div className="flex h-screen w-full overflow-hidden bg-[#0F1012] text-[#F2F3F5]">
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[256px] shrink-0 flex-col border-r border-[#23262D] bg-[#131417] transition-transform md:static md:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-4 py-4">
          <div className="flex items-center gap-2.5">
            <VortexLogoMark className="h-7 w-7 shrink-0" />
            <span className="font-display text-sm font-semibold tracking-tight text-white whitespace-nowrap">
              Vortex Code
            </span>
          </div>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="rounded-md p-1 text-[#7E8794] hover:text-white md:hidden"
            aria-label="Fechar menu"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-3 pb-3">
          <button
            type="button"
            onClick={handleNewChat}
            className="flex w-full items-center gap-2 rounded-lg border border-[#2B2E36] bg-[#1B1D22] px-3 py-2 text-xs font-medium text-[#F2F3F5] transition-colors hover:border-[#3A3E48] hover:bg-[#23262D]"
          >
            <Plus className="h-4 w-4" />
            <span>Nova conversa</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-3">
          <p className="mb-2 px-2 text-[11px] font-medium text-[#6C7482]">Conversas</p>
          {loadingData ? (
            <div className="space-y-2 px-2">
              <div className="h-7 animate-pulse rounded-md bg-[#1C1E23]" />
              <div className="h-7 animate-pulse rounded-md bg-[#1C1E23]" />
            </div>
          ) : conversations.length === 0 ? (
            <p className="px-2 text-xs text-[#6C7482]">Suas conversas aparecerão aqui.</p>
          ) : (
            <div className="space-y-0.5">
              {conversations.map((conv) => (
                <div
                  key={conv.id}
                  onClick={() => {
                    setActiveConvId(conv.id);
                    setSidebarOpen(false);
                  }}
                  className={`group flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-xs transition-colors ${
                    conv.id === activeConvId
                      ? 'bg-[#22252C] text-white'
                      : 'text-[#9AA2AE] hover:bg-[#1A1C21] hover:text-[#E4E7EC]'
                  }`}
                >
                  <span className="truncate pr-2">{conv.title}</span>
                  <button
                    type="button"
                    onClick={(e) => void handleDeleteConv(e, conv.id)}
                    className="opacity-0 transition-opacity hover:text-[#FCA5A5] group-hover:opacity-100"
                    title="Apagar conversa"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-1 border-t border-[#23262D] p-3">
          <button
            type="button"
            onClick={() => {
              unlockAudioOutput();
              setVoiceCallOpen(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg bg-[#E53935]/12 px-3 py-2 text-xs font-medium text-[#FCA5A5] transition-colors hover:bg-[#E53935]/20 hover:text-white"
          >
            <Phone className="h-4 w-4 text-[#E53935]" />
            <span>Ligar para a IA</span>
          </button>
          <button
            type="button"
            onClick={() => setActionHistoryOpen(true)}
            className="flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#9AA2AE] transition-colors hover:bg-[#1B1D22] hover:text-white"
          >
            <span className="flex items-center gap-2.5">
              <History className="h-4 w-4" />
              <span>Histórico de ações</span>
            </span>
            {actionHistory.length > 0 && (
              <span className="rounded bg-[#22252C] px-1.5 py-0.5 text-[10px] text-[#C8CDD6]">
                {actionHistory.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setSettingsTab('cursors');
              setSettingsOpen(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#9AA2AE] transition-colors hover:bg-[#1B1D22] hover:text-white"
          >
            <MousePointer2 className="h-4 w-4" />
            <span>Cursores</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSettingsTab('extension');
              setSettingsOpen(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#9AA2AE] transition-colors hover:bg-[#1B1D22] hover:text-white"
          >
            <Puzzle className="h-4 w-4" />
            <span>Baixar extensão</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                setSettingsTab('admin');
                setSettingsOpen(true);
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#FCA5A5] transition-colors hover:bg-[#E53935]/12 hover:text-white"
            >
              <Shield className="h-4 w-4 text-[#E53935]" />
              <span>Painel Admin</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setSettingsTab('free');
              setSettingsOpen(true);
            }}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#9AA2AE] transition-colors hover:bg-[#1B1D22] hover:text-white"
          >
            <Settings className="h-4 w-4" />
            <span>Configurações</span>
          </button>

          <div className="mt-2 flex items-center justify-between border-t border-[#20232A] px-2 pt-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-[#DCE0E8]">
                {profile.displayName || 'Senhor'}
              </p>
              <p className="truncate text-[11px] text-[#6C7482]">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => void signOut(auth)}
              title="Sair da conta"
              className="rounded-md p-1.5 text-[#7E8794] hover:bg-[#1E2026] hover:text-white"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex min-h-0 min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#23262D] bg-[#0F1012]/90 px-4 backdrop-blur-md md:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="rounded-md p-1.5 text-[#9AA2AE] hover:bg-[#1B1D22] hover:text-white md:hidden"
              aria-label="Abrir menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-sm font-semibold text-white">
                {activeConv?.title || 'Vortex Code'}
              </h1>
              <p className="truncate text-[11px] text-[#7E8794]">
                {providerDisplay} · {profile.activeModel} ·{' '}
                {profile.activeModelHasVision ? 'Com visão' : 'Sem visão'}
                {liveScreenActive ? ' · Tela ao vivo' : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isDesktopElectron() && (
              <button
                type="button"
                onClick={() => {
                  setSettingsTab('extension');
                  setSettingsOpen(true);
                }}
                title={
                  extensionConnected
                    ? 'Extensão Vortex Code Bridge conectada'
                    : 'Extensão desconectada — clique para ver como instalar'
                }
                className={`hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:inline-flex ${
                  extensionConnected
                    ? 'border-[#16A34A]/40 bg-[#052E16]/50 text-[#86EFAC] hover:bg-[#052E16]/80'
                    : 'border-[#E53935]/40 bg-[#2A1214]/50 text-[#FCA5A5] hover:bg-[#2A1214]/80'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    extensionConnected ? 'bg-[#4ADE80]' : 'bg-[#F87171]'
                  }`}
                />
                <span>{extensionConnected ? 'Extensão' : 'Extensão off'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActionHistoryOpen(true)}
              className="hidden items-center gap-1.5 rounded-lg border border-[#272A32] bg-[#16171A] px-3 py-1.5 text-xs font-medium text-[#9AA2AE] transition-colors hover:text-white whitespace-nowrap shrink-0 sm:inline-flex"
              title="Abrir histórico de ações no PC"
            >
              <History className="h-3.5 w-3.5" />
              <span>Ações</span>
            </button>
            <button
              type="button"
              onClick={() =>
                void handleUpdateProfile({
                  floatingPanelEnabled: !profile.floatingPanelEnabled,
                })
              }
              className={`hidden items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:inline-flex ${
                profile.floatingPanelEnabled
                  ? 'border-[#3B404C] bg-[#22252C] text-white'
                  : 'border-[#272A32] bg-[#16171A] text-[#9AA2AE] hover:text-white'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              <span>{profile.floatingPanelEnabled ? 'Painel ativo' : 'Painel'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                unlockAudioOutput();
                setVoiceCallOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#E53935] px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#DC2626] whitespace-nowrap shrink-0"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>Ligar</span>
            </button>
          </div>
        </header>

        {systemConfig?.announcement && (
          <div className="border-b border-[#262932] bg-[#15171C] px-4 py-2 text-center text-xs text-[#C8CDD6]">
            {systemConfig.announcement}
          </div>
        )}

        {/* Messages */}
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 md:px-8">
          <div className="mx-auto w-full max-w-[820px]">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <VortexLogoMark className="mb-5 h-12 w-12" />
                <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
                  Às suas ordens, senhor.
                </h2>
                <p className="mt-2 max-w-md text-sm text-[#8E96A4]">
                  Envie arquivos, imagens, ative a câmera verde no painel flutuante para eu ver sua
                  tela ao vivo, ou clique em Ligar para falar direto comigo.
                </p>

                <div className="mt-8 grid w-full max-w-2xl grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {QUICK_SUGGESTIONS.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => void sendMessageCore(item)}
                      className="rounded-xl border border-[#252830] bg-[#151619] px-4 py-3 text-left text-xs text-[#C8CDD6] transition-colors hover:border-[#3A3F4B] hover:bg-[#1C1E23] hover:text-white"
                    >
                      {item}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-6">
                {messages.map((msg) => {
                  const isUser = msg.role === 'user';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}
                    >
                      <div className="mb-1 flex items-center gap-2 px-1 text-[11px] text-[#6E7785]">
                        <span>{isUser ? 'Senhor' : 'Vortex Code'}</span>
                        {msg.hasAttachment && msg.attachmentName && (
                          <span>· {msg.attachmentName}</span>
                        )}
                      </div>

                      {isUser ? (
                        <div className="min-w-0 max-w-[85%] rounded-2xl border border-[#2C3039] bg-[#1B1D23] px-4 py-2.5 text-sm leading-relaxed text-[#F2F3F5]">
                          {msg.localImagePreview && (
                            <img
                              src={msg.localImagePreview}
                              alt={msg.attachmentName || 'Imagem enviada'}
                              className="mb-2 max-h-56 rounded-lg border border-[#2C3039] object-contain"
                            />
                          )}
                          <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]">
                            {msg.content}
                          </p>
                        </div>
                      ) : (
                        <div className="w-full max-w-[96%] py-0.5">
                          {(msg.streaming ||
                            (msg.activityLog && msg.activityLog.length > 0) ||
                            Boolean(msg.thoughtSummary)) && (
                            <div className="mb-2.5 rounded-xl border border-[#23262F] bg-[#131519]">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedThoughtIds((prev) => ({
                                    ...prev,
                                    [msg.id]: !prev[msg.id],
                                  }))
                                }
                                className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-[11.5px] text-[#A2AAB7] hover:text-white"
                              >
                                <span className="flex min-w-0 items-center gap-2">
                                  {msg.streaming ? (
                                    msg.liveStatus?.toLowerCase().includes('pesquis') ? (
                                      <Globe className="h-3.5 w-3.5 shrink-0 animate-pulse text-[#E53935]" />
                                    ) : (
                                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#E53935]" />
                                    )
                                  ) : (
                                    <Check className="h-3.5 w-3.5 shrink-0 text-[#4ADE80]" />
                                  )}
                                  <span className="truncate font-medium">
                                    {msg.streaming
                                      ? msg.liveStatus || 'Pensando...'
                                      : msg.sources && msg.sources.length > 0
                                        ? `Pesquisou na web (${msg.sources.length} fontes)`
                                        : 'Etapas concluídas'}
                                  </span>
                                </span>
                                {expandedThoughtIds[msg.id] ? (
                                  <ChevronUp className="h-3.5 w-3.5 shrink-0" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                                )}
                              </button>
                              {expandedThoughtIds[msg.id] && (
                                <div className="space-y-2 border-t border-[#20232C] px-3 py-2.5 text-[11.5px] text-[#8E96A4]">
                                  {msg.activityLog && msg.activityLog.length > 0 && (
                                    <div className="space-y-1">
                                      {msg.activityLog.map((step, sIdx) => (
                                        <div key={sIdx} className="flex items-center gap-2">
                                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E53935]/70" />
                                          <span>{step}</span>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                  {msg.thoughtSummary && (
                                    <p className="whitespace-pre-wrap border-t border-[#1E2129] pt-2 leading-relaxed text-[#9AA2AE]">
                                      {msg.thoughtSummary}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                          {msg.content ? (
                            <MessageContent content={msg.content} sources={msg.sources} />
                          ) : null}

                          {!msg.streaming && msg.content && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleCopyAssistant(msg.id, msg.content)}
                                className="inline-flex items-center gap-1.5 rounded-md border border-[#252830] bg-[#141518] px-2.5 py-1 text-[11px] font-medium text-[#9AA2AE] transition-colors hover:border-[#353944] hover:text-white"
                              >
                                {copiedMsgId === msg.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-[#4ADE80]" />
                                    <span className="text-[#86EFAC]">Copiado</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    <span>Copiar resposta</span>
                                  </>
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleListenMessage(msg)}
                                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                  speakingMsgId === msg.id
                                    ? 'border-[#E53935]/60 bg-[#E53935]/15 text-[#FCA5A5] hover:bg-[#E53935]/25'
                                    : 'border-[#252830] bg-[#141518] text-[#9AA2AE] hover:border-[#353944] hover:text-white'
                                }`}
                              >
                                {speakingMsgId === msg.id ? (
                                  <>
                                    <Square className="h-3 w-3 fill-current" />
                                    <span>Parar voz</span>
                                  </>
                                ) : (
                                  <>
                                    <Volume2 className="h-3 w-3" />
                                    <span>Ouvir</span>
                                  </>
                                )}
                              </button>
                            </div>
                          )}

                          {msg.actionType && msg.actionStatus !== 'none' && (
                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2A2D35] bg-[#141518] px-3.5 py-2.5 text-xs">
                              <div className="flex items-center gap-2 text-[#C8CDD6]">
                                {msg.actionStatus === 'executed' ? (
                                  <Check className="h-4 w-4 text-[#4ADE80]" />
                                ) : msg.actionStatus === 'running' ? (
                                  <Loader2 className="h-4 w-4 animate-spin text-[#7DD3FC]" />
                                ) : (
                                  <ShieldAlert className="h-4 w-4 text-[#E53935]" />
                                )}
                                <span className="font-medium">{msg.actionTitle}</span>
                                <span className="text-[#7E8794]">
                                  ·{' '}
                                  {msg.actionStatus === 'pending'
                                    ? 'Aguardando confirmação'
                                    : msg.actionStatus === 'running'
                                      ? 'Executando...'
                                      : msg.actionStatus === 'executed'
                                        ? 'Executado'
                                        : msg.actionStatus === 'stopped'
                                          ? 'Parado'
                                          : msg.actionStatus === 'blocked'
                                            ? 'Bloqueado por segurança'
                                            : msg.actionStatus === 'denied'
                                              ? 'Cancelado'
                                              : msg.actionStatus === 'failed'
                                                ? 'Falhou'
                                                : 'Autorizado'}
                                </span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                {msg.actionStatus === 'running' && (
                                  <button
                                    type="button"
                                    onClick={() => void handleStopEverything()}
                                    className="inline-flex items-center gap-1 rounded-md border border-[#E53935]/60 bg-[#E53935]/15 px-2.5 py-1 font-medium text-[#FCA5A5] hover:bg-[#E53935]/25"
                                  >
                                    <Square className="h-3 w-3 fill-current" />
                                    <span>Parar</span>
                                  </button>
                                )}
                                {msg.actionStatus === 'pending' && activeConvId && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      const actionObj: VortexAction = {
                                        type: msg.actionType as VortexAction['type'],
                                        title: msg.actionTitle,
                                        payload: msg.actionPayload,
                                      };
                                      let confirmationId: string | undefined;
                                      const norm = normalizeExecutorActionClient(actionObj);
                                      if (
                                        norm &&
                                        (norm.type === 'run_command' ||
                                          norm.type === 'shutdown' ||
                                          norm.type === 'restart') &&
                                        window.vortexDesktop?.prepareAction
                                      ) {
                                        const prep = await window.vortexDesktop.prepareAction({ action: norm });
                                        if (!prep.ok && prep.blocked) {
                                          showToast(prep.error || 'Ação bloqueada.', 'error');
                                          return;
                                        }
                                        confirmationId = prep.confirmationId;
                                      }
                                      setPendingPermission({
                                        action: norm || actionObj,
                                        convId: activeConvId,
                                        messageId: msg.id,
                                        confirmationId,
                                      });
                                    }}
                                    className="rounded-md bg-[#22252C] px-2.5 py-1 font-medium text-white hover:bg-[#2E323C]"
                                  >
                                    Revisar
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </div>

        {/* Bottom Composer */}
        <div className="shrink-0 border-t border-[#23262D] bg-[#0F1012] px-4 py-3.5 md:px-8">
          <div className="mx-auto w-full max-w-[820px]">
            {attachment && (
              <div className="mb-2 flex items-center justify-between rounded-lg border border-[#2C3038] bg-[#16171A] px-3 py-2 text-xs">
                <div className="flex items-center gap-2.5 truncate">
                  {attachment.kind === 'image' && attachment.dataUrl ? (
                    <img
                      src={attachment.dataUrl}
                      alt="Anexo"
                      className="h-8 w-8 rounded object-cover"
                    />
                  ) : (
                    <FileText className="h-5 w-5 shrink-0 text-[#E53935]" />
                  )}
                  <span className="truncate text-[#DCE0E8]">{attachment.name}</span>
                  <span className="shrink-0 text-[#6E7785]">
                    · {attachment.kind === 'image' ? 'Imagem' : attachment.kind === 'pdf' ? 'PDF' : 'Arquivo'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  className="text-[#8C94A0] hover:text-white"
                  aria-label="Remover anexo"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            )}

            {recorderOpen ? (
              <AudioRecorderBar
                groqApiKey={apiKeys.groq?.apiKey || ''}
                geminiApiKey={apiKeys.gemini_voice?.apiKey || ''}
                preferredProvider={profile.activeProvider === 'groq' ? 'groq' : 'gemini'}
                onCancel={() => setRecorderOpen(false)}
                onError={(msg) => showToast(msg, 'error')}
                onTranscribed={(transcript, provider) => {
                  setRecorderOpen(false);
                  const prefix = dictBaseInputRef.current.trim();
                  setInput(prefix ? `${prefix} ${transcript}` : transcript);
                  window.setTimeout(() => textareaRef.current?.focus(), 40);
                  showToast(
                    `Áudio transcrito (${provider === 'groq' ? 'Groq Whisper' : 'Gemini'}).`
                  );
                }}
              />
            ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void sendMessageCore(input);
              }}
              onClick={(e) => {
                if (e.target === e.currentTarget) {
                  textareaRef.current?.focus();
                }
              }}
              className="flex flex-col rounded-2xl border border-[#2B2E36] bg-[#16171A] px-2.5 pt-2 pb-2 transition-colors focus-within:border-[#434855]"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf,.txt,.md,.json,.csv,.js,.ts,.tsx,.jsx,.py,.ps1,.html,.css,.sql,.xml,.yml,.yaml,.log,.sh"
                onChange={handleFileChange}
                className="hidden"
              />

              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    void sendMessageCore(input);
                  }
                }}
                placeholder={
                  liveScreenActive
                    ? 'Tela ao vivo ativa — pergunte qualquer coisa sobre sua tela...'
                    : dictating
                      ? 'Ouvindo o senhor... fale agora.'
                      : 'Digite sua mensagem para o Vortex Code...'
                }
                aria-label="Mensagem para o Vortex Code"
                className="block w-full min-w-0 min-h-[48px] max-h-[220px] resize-none overflow-y-auto break-words bg-transparent px-1.5 py-2 text-[15px] leading-6 text-[#F2F3F5] placeholder-[#656D7A] focus:outline-none focus-visible:shadow-none"
              />

              <div className="mt-1 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Enviar arquivo ou imagem para análise"
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#8E96A4] transition-colors hover:bg-[#23262E] hover:text-white"
                  >
                    <Paperclip className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleLiveScreen()}
                    disabled={!profile.activeModelHasVision}
                    title={
                      !profile.activeModelHasVision
                        ? 'Bloqueado: selecione um modelo com visão'
                        : liveScreenActive
                          ? 'Tela ao vivo ativa (verde) — clique para parar'
                          : 'Ativar visão da tela ao vivo'
                    }
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      !profile.activeModelHasVision
                        ? 'cursor-not-allowed text-[#4A505C]'
                        : liveScreenActive
                          ? 'bg-[#16A34A] text-white shadow-[0_0_14px_rgba(22,163,74,0.6)] hover:bg-[#15803D]'
                          : 'text-[#8E96A4] hover:bg-[#23262E] hover:text-white'
                    }`}
                  >
                    {!profile.activeModelHasVision ? (
                      <Lock className="h-4 w-4" />
                    ) : (
                      <Camera className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={toggleDictation}
                    title={dictating ? 'Parar ditado' : 'Gravar áudio para transcrever em português'}
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      dictating
                        ? 'bg-[#E53935] text-white'
                        : 'text-[#8E96A4] hover:bg-[#23262E] hover:text-white'
                    }`}
                  >
                    {dictating ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </button>

                  {sending || runningActionId ? (
                    <button
                      type="button"
                      onClick={() => void handleStopEverything()}
                      className="flex h-9 items-center justify-center gap-1.5 rounded-xl bg-[#E53935] px-3 text-xs font-medium text-white transition-colors hover:bg-[#DC2626]"
                      aria-label="Parar resposta ou ação"
                      title="Parar resposta da IA e comando em execução"
                    >
                      <Square className="h-3.5 w-3.5 fill-current" />
                      <span>Parar</span>
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={!input.trim() && !attachment && !liveScreenActive}
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F2F3F5] text-[#0F1012] transition-colors hover:bg-white disabled:opacity-35"
                      aria-label="Enviar mensagem"
                    >
                      <Send className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </form>
            )}
          </div>
        </div>
      </main>

      <FloatingPanel
        visible={profile.floatingPanelEnabled}
        initialX={profile.floatingPanelX}
        initialY={profile.floatingPanelY}
        hasVision={profile.activeModelHasVision}
        liveScreenActive={liveScreenActive}
        groqApiKey={apiKeys.groq?.apiKey || ''}
        geminiApiKey={apiKeys.gemini_voice?.apiKey || ''}
        hasGeminiKey={Boolean(apiKeys.gemini_voice?.apiKey || desktopAiStudioStatus.hasKey)}
        preferredSttProvider={profile.activeProvider === 'groq' ? 'groq' : 'gemini'}
        onMoveEnd={(x, y) => void handleUpdateProfile({ floatingPanelX: x, floatingPanelY: y })}
        onClose={() => void handleUpdateProfile({ floatingPanelEnabled: false })}
        onQuickVoiceSend={(text) => void sendMessageCore(text)}
        onToggleLiveScreen={handleToggleLiveScreen}
      />

      <VoiceCallModal
        open={voiceCallOpen}
        onClose={handleVoiceCallClose}
        voiceProvider={profile.voiceProvider}
        voiceName={profile.voiceName}
        modelName={profile.activeModel}
        isAiSpeaking={isAiSpeaking}
        aiAudioLevel={aiAudioLevel}
        isThinking={sending}
        liveStatus={callLiveStatus}
        lastAiReply={lastSpokenReply}
        liveScreenActive={liveScreenActive}
        groqApiKey={apiKeys.groq?.apiKey || ''}
        geminiApiKey={apiKeys.gemini_voice?.apiKey || ''}
        hasGeminiKey={Boolean(apiKeys.gemini_voice?.apiKey || desktopAiStudioStatus.hasKey)}
        preferredSttProvider={profile.activeProvider === 'groq' ? 'groq' : 'gemini'}
        onSendVoiceMessage={handleVoiceCallSend}
        onStopAiAudio={handleStopAiAudio}
      />

      <PermissionModal
        action={pendingPermission?.action || null}
        onDecision={(decision, reason) => void handlePermissionDecision(decision, reason)}
      />

      <ActionHistoryModal
        open={actionHistoryOpen}
        onClose={() => setActionHistoryOpen(false)}
        entries={actionHistory}
        isDesktop={Boolean(window.vortexDesktop?.isDesktop)}
        onStopAction={(id) => void handleStopSingleAction(id)}
        onClearHistory={() => void handleClearActionHistory()}
      />

      <SettingsModal
        open={settingsOpen}
        initialTab={settingsTab}
        onClose={() => setSettingsOpen(false)}
        user={user}
        profile={profile}
        apiKeys={apiKeys}
        permissions={permissions}
        onSaveApiKey={handleSaveApiKey}
        onRemoveApiKey={handleRemoveApiKey}
        onUpdateProfile={handleUpdateProfile}
        onRevokePermission={handleRevokePermission}
        onResetFloatingPos={handleResetFloatingPos}
        onApplyCursor={handleApplyCursor}
        onRestoreWindowsCursor={handleRestoreWindowsCursor}
        extensionConnected={extensionConnected}
        onCheckExtensionStatus={checkExtensionStatus}
        desktopAiStudioStatus={desktopAiStudioStatus}
        onVerifyDesktopAiStudioKey={handleVerifyDesktopAiStudioKey}
        onRemoveDesktopAiStudioKey={handleRemoveDesktopAiStudioKey}
      />

      {toast && (
        <div
          className={`fixed bottom-5 right-5 z-[60] max-w-sm rounded-xl border px-4 py-2.5 text-xs shadow-xl ${
            toast.kind === 'error'
              ? 'border-[#E53935]/50 bg-[#1F1214] text-[#FCA5A5]'
              : 'border-[#30343E] bg-[#191B21] text-[#E4E7EC]'
          }`}
        >
          {toast.text}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <VortexWorkspace />
    </ErrorBoundary>
  );
}
