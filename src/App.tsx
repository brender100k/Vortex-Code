import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileCode2,
  FileText,
  FolderOpen,
  FolderPlus,
  Globe,
  History,
  Images,
  Loader2,
  Lock,
  LogOut,
  Menu,
  MessageSquare,
  Mic,
  MicOff,
  Monitor,
  MoreHorizontal,
  MousePointer2,
  PackageCheck,
  Paperclip,
  Pencil,
  Phone,
  Pin,
  PinOff,
  Plus,
  Puzzle,
  RotateCcw,
  Send,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Undo2,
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
  startAudioRecording,
  stopSpeaking,
  transcribeAudioBlob,
  unlockAudioOutput,
  type RecordedAudioSession,
} from './lib/speech';
import {
  computeSpeechBandEnergy,
  LiveCallClient,
  LivePcmPlayer,
  resampleTo16kPcmBase64,
  type LiveToolCallItem,
} from './lib/liveVoice';
import {
  ACTION_LABELS,
  ADMIN_EMAIL,
  EXTENSION_VERSION,
  type ActionHistoryEntry,
  type ActionLiveProgress,
  type ActionSourceMeta,
  type ApiKeyProviderId,
  type ApiKeyRecord,
  type AttachmentPayload,
  type ChatMessage,
  type ChatProviderId,
  type Conversation,
  type DesktopExecutorActionType,
  type DevCompileResult,
  type DevFileChange,
  type DevPreviewServerStatus,
  type DevProgressItem,
  type DevProjectCardData,
  type DevProjectFileEntry,
  type DevProjectInfo,
  type DevRunPlan,
  type DevRunState,
  type DevRuntimeKind,
  type FloatingVoiceStatus,
  type MusicControlAction,
  type MusicPlatform,
  type MusicPlatformPreference,
  type MusicState,
  type PermissionRule,
  type ProviderModelItem,
  type ProviderVoiceItem,
  type RecentTrackEntry,
  type SystemConfig,
  type UserProfile,
  type VortexAction,
  type WorkspaceMode,
} from './types/vortex';
import {
  detectMusicPlatformOverride,
  detectStandalonePlatformReply,
  extractMusicSuggestionFromText,
  formatMusicControlReply,
  formatTimingsSummary,
  isSimpleActionPrompt,
  MUSIC_PLATFORM_LABELS,
  parseInstantMusicCommand,
} from './lib/musicCommands';
import {
  detectTextLanguage,
  getSavedLanguage,
  getSpeechLocale,
  getTranslations,
  isTrivialChatMessage,
  saveLanguage,
  type AppLanguage,
} from './lib/i18n';
import {
  buildIsolatedPreviewBundle,
  computeUnifiedDiff,
  downloadVirtualProjectZip,
  normalizeSafeRelativePath,
  parseDevFileBlocks,
  stripCodeBlocksForDevChat,
} from './lib/devFiles';
import {
  isAllowedDevModel,
  isRateLimitOrQuotaError,
  loadDevModelSelection,
  saveDevModelSelection,
  type DevModelSelection,
} from './lib/devModels';
import { getDevTemplateFiles, type DevTemplateId } from './lib/devTemplates';
import { ActionHistoryModal } from './components/ActionHistoryModal';
import { AudioRecorderBar } from './components/AudioRecorderBar';
import { AuthScreen, VortexLogoMark } from './components/AuthScreen';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { CreateProjectModal } from './components/CreateProjectModal';
import { DevModelSelector } from './components/DevModelSelector';
import { DevPreviewModal } from './components/DevPreviewModal';
import { DevProjectPanel } from './components/DevProjectPanel';
import {
  ConfirmRunModal,
  InstallPackagesModal,
  MissingRuntimeModal,
} from './components/DevRunModals';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FloatingPanel } from './components/FloatingPanel';
import { MessageContent } from './components/MessageContent';
import { openExternalHttps } from './lib/officialLinks';
import { PermissionModal } from './components/PermissionModal';
import { QuickApiKeyModal } from './components/QuickApiKeyModal';
import { SettingsModal, type SettingsTabId } from './components/SettingsModal';
import { SplashScreen } from './components/SplashScreen';
import { VoiceCallModal } from './components/VoiceCallModal';
import { TERMS_STORAGE_KEY, WelcomeTermsScreen } from './components/WelcomeTermsScreen';
import {
  DEFAULT_SPHERE_COLOR,
  loadSavedSphereColor,
  normalizeHexColor,
  saveSphereColorLocally,
} from './lib/sphereColors';
import {
  saveContinuousListeningLocally,
  startContinuousWakeListener,
  type ContinuousWakeSession,
} from './lib/wakeWord';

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
  sphereColor: loadSavedSphereColor(),
  continuousListening: false,
};

function wantsStopLiveScreenView(text: string): boolean {
  const clean = String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return /\b(desliga|desligue|desligar|para|pare|parar|fecha|feche|fechar|oculta|stop|turn off|close)\b.*\b(camera|tela ao vivo|visao de tela|compartilhamento)\b|\bpara de (olhar|ver) (a )?(minha )?tela\b/i.test(
    clean
  );
}

function wantsLiveScreenView(text: string): boolean {
  const clean = String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  if (!clean.trim() || wantsStopLiveScreenView(clean)) return false;
  return (
    /\b(olha|olhe|olhar|veja|ver|ve|analisa|analise|analisar|confere|confira|conferir|observa|observe|observar|da uma olhada|me ajuda com|le|leia|ler)\b.*\b(minha tela|a tela|na tela|essa tela|tela agora|o que (eu )?(to|estou|tava|estava) fazendo|aqui na tela)\b/i.test(
      clean
    ) ||
    /\b(liga|ligue|ligar|ativa|ative|ativar|abre|abra|abrir|compartilha|compartilhe|compartilhar)\b.*\b(camera|tela ao vivo|visao de tela|compartilhamento de tela)\b/i.test(
      clean
    ) ||
    /\b(clica|clique|clicar|aperta|aperte|apertar|digita|digite|digitar|rola|role|rolar|envia|envie|enviar|manda|mande|mandar)\b.*\b(tela|botao|icone|mensagem|chat|campo|contato|essa pessoa|esse contato|nele|nela|ali|aqui|pagina)\b/i.test(
      clean
    ) ||
    /\b(look at|see|watch|check|analyze|read|share|turn on|click|type|scroll)\b.*\b(my screen|the screen|on screen|screen camera|on the screen)\b/i.test(
      clean
    )
  );
}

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
  const [floatingPanelTransitioning, setFloatingPanelTransitioning] = useState(false);
  const [attachment, setAttachment] = useState<AttachmentPayload | null>(null);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);

  const [dictating, setDictating] = useState(false);
  const [recorderOpen, setRecorderOpen] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<SettingsTabId>('free');
  const [voiceCallOpen, setVoiceCallOpen] = useState(false);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [isPreparingAiSpeech, setIsPreparingAiSpeech] = useState(false);
  const [aiAudioLevel, setAiAudioLevel] = useState(0);
  const [aiCallMuted, setAiCallMuted] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [callLiveStatus, setCallLiveStatus] = useState('');
  const [lastSpokenReply, setLastSpokenReply] = useState('');
  const [voiceCallError, setVoiceCallError] = useState('');
  const [expandedThoughtIds, setExpandedThoughtIds] = useState<Record<string, boolean>>({});
  const [extensionConnected, setExtensionConnected] = useState(false);
  const [extensionConnectedVersion, setExtensionConnectedVersion] = useState<string>('');
  const [extensionNeedsReload, setExtensionNeedsReload] = useState(false);
  const [preferredMusicPlatform, setPreferredMusicPlatform] = useState<MusicPlatformPreference>(
    () => {
      try {
        const saved = window.localStorage.getItem('vortex_preferred_music_platform');
        if (
          saved === 'ask' ||
          saved === 'spotify' ||
          saved === 'youtube' ||
          saved === 'youtube_music' ||
          saved === 'deezer' ||
          saved === 'soundcloud'
        ) {
          return saved;
        }
        return 'ask';
      } catch {
        return 'ask';
      }
    }
  );
  const [activeMusicPlatform, setActiveMusicPlatform] = useState<MusicPlatform | null>(null);
  const [recentTracks, setRecentTracks] = useState<RecentTrackEntry[]>(() => {
    try {
      const raw = window.localStorage.getItem('vortex_recent_tracks_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
    } catch {
      return [];
    }
  });
  const [currentMusicState, setCurrentMusicState] = useState<MusicState | null>(null);
  const [musicStatusLabel, setMusicStatusLabel] = useState<'' | 'Procurando...' | 'Tocando'>('');
  const [bgVoiceStatus, setBgVoiceStatus] = useState<FloatingVoiceStatus>('idle');
  const [bgVoiceLevel, setBgVoiceLevel] = useState(0);
  const [bgVoiceNote, setBgVoiceNote] = useState('');
  const [bgVoiceWarning, setBgVoiceWarning] = useState('');
  const [bgVoiceReconnecting, setBgVoiceReconnecting] = useState(false);
  const [bgWakeMicActive, setBgWakeMicActive] = useState(false);
  const [bgMicMuted, setBgMicMuted] = useState(false);
  const [bgActionBusy, setBgActionBusy] = useState(false);
  const [spotifyStatus, setSpotifyStatus] = useState<{
    configured: boolean;
    connected: boolean;
    displayName: string;
    product: string;
  }>({ configured: false, connected: false, displayName: '', product: '' });
  const [spotifyBusy, setSpotifyBusy] = useState(false);
  const [language, setLanguage] = useState<AppLanguage>(() => getSavedLanguage());
  const t = getTranslations(language);
  const [activeModelRuntime, setActiveModelRuntime] = useState<string>('');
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
  const [actionLiveProgress, setActionLiveProgress] = useState<ActionLiveProgress | null>(null);
  const [devModelSelection, setDevModelSelection] = useState<DevModelSelection>(() =>
    loadDevModelSelection()
  );
  const [devReadOnlySession, setDevReadOnlySession] = useState(false);
  const devReadOnlySessionRef = useRef(false);
  const [quickKeyPrompt, setQuickKeyPrompt] = useState<{
    open: boolean;
    provider: ChatProviderId;
    modelId?: string;
    modelName?: string;
    hasVision?: boolean;
    resumePrompt?: string;
  } | null>(null);
  const [devRateLimitState, setDevRateLimitState] = useState<{
    provider: ChatProviderId;
    model: string;
    prompt: string;
    partialOutput: string;
    remainingSec: number;
    error: string;
  } | null>(null);
  const [devSavedProgress, setDevSavedProgress] = useState<{
    convId: string;
    lastPrompt: string;
    completedStages: string[];
    pendingStage: string;
    updatedAt: string;
  } | null>(null);
  const devLastErrorSigRef = useRef('');
  const devSameErrorCountRef = useRef(0);
  const devContinueCountRef = useRef(0);
  const devAccumulatedRawRef = useRef('');
  const devRateLimitTimerRef = useRef<number | null>(null);

  // Chat / Dev tabs, + menu, conversation menu, and Dev project workspace
  const [activeTab, setActiveTab] = useState<WorkspaceMode>('chat');
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [openConvMenuId, setOpenConvMenuId] = useState<string | null>(null);
  const [renamingConvId, setRenamingConvId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [deleteConfirmConv, setDeleteConfirmConv] = useState<Conversation | null>(null);
  const [createProjectModalOpen, setCreateProjectModalOpen] = useState(false);

  const [devProject, setDevProject] = useState<DevProjectInfo | null>(null);
  const [devSelectedPath, setDevSelectedPath] = useState<string | null>(null);
  const [devSelectedContent, setDevSelectedContent] = useState('');
  const [devSelectedLoading, setDevSelectedLoading] = useState(false);
  const [devViewMode, setDevViewMode] = useState<'diff' | 'code'>('diff');
  const [devLatestChanges, setDevLatestChanges] = useState<Record<string, DevFileChange>>({});
  const [devPanelOpen, setDevPanelOpen] = useState(false);
  const [devUndoCount, setDevUndoCount] = useState(0);
  const [devZipLoading, setDevZipLoading] = useState(false);
  const [devPreviewOpen, setDevPreviewOpen] = useState(false);
  const [devPreviewHtml, setDevPreviewHtml] = useState('');
  const [devPreviewCompiling, setDevPreviewCompiling] = useState(false);
  const [devPreviewError, setDevPreviewError] = useState('');
  const [devPreviewMissingNode, setDevPreviewMissingNode] = useState(false);
  const [devPreviewUnknownPackages, setDevPreviewUnknownPackages] = useState<string[]>([]);
  const [devPreviewDesktopShot, setDevPreviewDesktopShot] = useState('');
  const [devPreviewMobileShot, setDevPreviewMobileShot] = useState('');
  const [devPreviewServerStatus, setDevPreviewServerStatus] = useState<DevPreviewServerStatus>({
    running: false,
    url: '',
    port: 0,
    projectRoot: '',
  });
  const [devPreviewServerLoading, setDevPreviewServerLoading] = useState(false);
  const [devRunState, setDevRunState] = useState<DevRunState>({
    status: 'idle',
    runId: null,
    runtime: null,
    mode: null,
    commandDisplay: '',
    entryFile: '',
    logs: [],
    exitCode: null,
    durationMs: null,
    missingRuntime: null,
    errorText: '',
  });
  const [devRunPlan, setDevRunPlan] = useState<DevRunPlan | null>(null);
  const [devInstallModalOpen, setDevInstallModalOpen] = useState(false);
  const [devInstallDefaultRuntime, setDevInstallDefaultRuntime] = useState<DevRuntimeKind>('python');
  const [devMissingRuntime, setDevMissingRuntime] = useState<DevRuntimeKind | null>(null);
  const [devCheckingRuntime, setDevCheckingRuntime] = useState(false);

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
  const lastMusicSuggestionRef = useRef('');
  const currentMusicStateRef = useRef<MusicState | null>(null);
  const activeTabRef = useRef<WorkspaceMode>('chat');
  const devProjectRef = useRef<DevProjectInfo | null>(null);
  const devProjectsByConvRef = useRef<Record<string, DevProjectInfo>>({});
  const devUndoStackByConvRef = useRef<Record<string, DevFileChange[][]>>({});
  const webVirtualFilesRef = useRef<Record<string, string>>({});
  const lastTabConvIdRef = useRef<{ chat: string | null; dev: string | null }>({
    chat: null,
    dev: null,
  });
  const workspaceSessionRef = useRef(0);
  const autoFixTimerRef = useRef<number | null>(null);
  const plusMenuRef = useRef<HTMLDivElement>(null);
  const devRunOutputRef = useRef('');
  const devRunMetaRef = useRef<{
    runId: string | null;
    runtime: DevRuntimeKind | null;
    mode: 'run' | 'install' | null;
    commandDisplay: string;
    entryFile: string;
    autoFixSent: boolean;
  }>({
    runId: null,
    runtime: null,
    mode: null,
    commandDisplay: '',
    entryFile: '',
    autoFixSent: false,
  });
  const sendMessageCoreRef = useRef<
    ((text: string, options?: { voiceMode?: boolean; backgroundVoice?: boolean }) => Promise<void>) | null
  >(null);
  const devRefreshFilesRef = useRef<(() => Promise<void>) | null>(null);
  const devAutoFixAttemptRef = useRef(0);
  const activeMusicPlatformRef = useRef<MusicPlatform | null>(null);
  const recentTracksRef = useRef<RecentTrackEntry[]>(recentTracks);
  const pendingMusicPlatformQuestionRef = useRef<{ query: string } | null>(null);
  const bgRecRef = useRef<RecordedAudioSession | null>(null);
  const bgSpeechRecRef = useRef<ReturnType<typeof createSpeechRecognizer>>(null);
  const bgVoiceStatusRef = useRef<FloatingVoiceStatus>('idle');
  const bgVoiceCancelledRef = useRef(false);
  const bgKeepMicOpenRef = useRef(false);
  const bgMicMutedRef = useRef(false);
  const bgActionBusyCountRef = useRef(0);
  const bgSpeechActiveCountRef = useRef(0);
  const bgSpeechChainRef = useRef<Promise<void>>(Promise.resolve());
  const wakeSessionRef = useRef<ContinuousWakeSession | null>(null);
  const bgReconnectTimerRef = useRef<number | null>(null);
  const bgRearmMicTimerRef = useRef<number | null>(null);
  const bgReconnectAttemptsRef = useRef(0);
  const pendingBgRetryAudioRef = useRef<{ blob: Blob; mimeType: string } | null>(null);
  const bgSilenceTimerRef = useRef<number | null>(null);
  const bgVadCtxRef = useRef<AudioContext | null>(null);
  const bgVadRafRef = useRef<number | null>(null);
  const bgLiveClientRef = useRef<LiveCallClient | null>(null);
  const bgLivePlayerRef = useRef<LivePcmPlayer | null>(null);
  const bgLiveStreamRef = useRef<MediaStream | null>(null);
  const bgLiveAudioCtxRef = useRef<AudioContext | null>(null);
  const bgLiveProcRef = useRef<ScriptProcessorNode | null>(null);
  const bgLiveRafRef = useRef<number | null>(null);
  const bgLiveLevelTimerRef = useRef<number | null>(null);
  const bgLiveGuardTimerRef = useRef<number | null>(null);
  const bgLiveToolPendingRef = useRef(0);
  const bgLiveTurnDoneRef = useRef(false);
  const bgLivePlayingRef = useRef(false);
  const bgLiveEndOfTurnSentRef = useRef(false);
  const bgLiveResetTurnVadRef = useRef<(() => void) | null>(null);
  const resumeBgMicListeningRef = useRef<(() => void) | null>(null);
  const bgLiveUserAccRef = useRef('');
  const bgLiveAiAccRef = useRef('');
  const bgLiveHistoryRuntimeRef = useRef<Array<{ role: 'user' | 'assistant'; content: string }>>([]);
  const livePersistChainRef = useRef<Promise<void>>(Promise.resolve());
  const conversationsRef = useRef<Conversation[]>([]);
  const floatingRefocusTimerRef = useRef<number | null>(null);
  const fpAutoDeactivatedRef = useRef(false);
  const floatingPanelEnabledRef = useRef(false);

  const resetDevWorkspaceUi = useCallback(() => {
    setDevProject(null);
    devProjectRef.current = null;
    webVirtualFilesRef.current = {};
    setDevLatestChanges({});
    setDevSelectedPath(null);
    setDevSelectedContent('');
    setDevPanelOpen(false);
    setDevPreviewOpen(false);
    setDevPreviewHtml('');
    setDevPreviewError('');
    setDevPreviewMissingNode(false);
    setDevPreviewUnknownPackages([]);
    setDevPreviewDesktopShot('');
    setDevPreviewMobileShot('');
    setDevUndoCount(0);
  }, []);

  const cancelActiveWorkspaceSession = useCallback(() => {
    workspaceSessionRef.current += 1;
    if (autoFixTimerRef.current !== null) {
      window.clearTimeout(autoFixTimerRef.current);
      autoFixTimerRef.current = null;
    }
    if (devRateLimitTimerRef.current !== null) {
      window.clearInterval(devRateLimitTimerRef.current);
      devRateLimitTimerRef.current = null;
    }
    setDevRateLimitState(null);
    devAutoFixAttemptRef.current = 0;
    devLastErrorSigRef.current = '';
    devSameErrorCountRef.current = 0;
    devContinueCountRef.current = 0;
    devAccumulatedRawRef.current = '';
    if (streamAbortRef.current) {
      try {
        streamAbortRef.current.abort();
      } catch {
        // ignore
      }
      streamAbortRef.current = null;
    }
    sendingRef.current = false;
    setSending(false);
    setCallLiveStatus('');
    setPendingPermission(null);
    setAttachment(null);
  }, []);

  const syncDevProjectForConversation = useCallback(
    async (conv: Conversation | null) => {
      if (!conv || (conv.mode === 'dev' ? 'dev' : 'chat') !== 'dev' || !conv.projectPath) {
        resetDevWorkspaceUi();
        return;
      }

      setDevLatestChanges({});
      setDevSelectedPath(null);
      setDevSelectedContent('');
      setDevPanelOpen(false);
      setDevPreviewOpen(false);
      setDevPreviewHtml('');
      setDevPreviewError('');
      setDevPreviewMissingNode(false);
      setDevPreviewUnknownPackages([]);
      setDevPreviewDesktopShot('');
      setDevPreviewMobileShot('');

      const cached = devProjectsByConvRef.current[conv.id];
      setDevUndoCount((devUndoStackByConvRef.current[conv.id] || []).length);
      if (cached) {
        setDevProject(cached);
        devProjectRef.current = cached;
        return;
      }

      const isVirtual = conv.projectPath.startsWith('virtual://');
      const baseProj: DevProjectInfo = {
        name: conv.projectName || conv.title || 'projeto-vortex',
        path: conv.projectPath,
        isDesktopFolder: !isVirtual && Boolean(window.vortexDesktop?.isDesktop),
        files: [],
      };
      if (isVirtual) {
        webVirtualFilesRef.current = {};
      }
      setDevProject(baseProj);
      devProjectRef.current = baseProj;
      devProjectsByConvRef.current[conv.id] = baseProj;

      if (!isVirtual && window.vortexDesktop?.isDesktop && window.vortexDesktop.devListProjectFiles) {
        try {
          const res = await window.vortexDesktop.devListProjectFiles(conv.projectPath);
          if (
            res.ok &&
            activeConvIdRef.current === conv.id &&
            activeTabRef.current === 'dev'
          ) {
            const hydrated: DevProjectInfo = { ...baseProj, files: res.files || [] };
            devProjectsByConvRef.current[conv.id] = hydrated;
            setDevProject(hydrated);
            devProjectRef.current = hydrated;
          }
        } catch {
          // ignore if folder is no longer readable
        }
      }
    },
    [resetDevWorkspaceUi]
  );

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    devProjectRef.current = devProject;
  }, [devProject]);

  useEffect(() => {
    const onGlobalClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (plusMenuRef.current && target && !plusMenuRef.current.contains(target)) {
        setPlusMenuOpen(false);
      }
      if (target && !target.closest('[data-conv-menu-root]')) {
        setOpenConvMenuId(null);
      }
    };
    document.addEventListener('mousedown', onGlobalClick);
    return () => document.removeEventListener('mousedown', onGlobalClick);
  }, []);

  useEffect(() => {
    currentMusicStateRef.current = currentMusicState;
  }, [currentMusicState]);

  useEffect(() => {
    activeMusicPlatformRef.current = activeMusicPlatform;
  }, [activeMusicPlatform]);

  useEffect(() => {
    recentTracksRef.current = recentTracks;
    try {
      window.localStorage.setItem('vortex_recent_tracks_v1', JSON.stringify(recentTracks.slice(0, 20)));
    } catch {
      // ignore storage errors
    }
  }, [recentTracks]);

  useEffect(() => {
    bgVoiceStatusRef.current = bgVoiceStatus;
  }, [bgVoiceStatus]);

  useEffect(() => {
    bgMicMutedRef.current = bgMicMuted;
  }, [bgMicMuted]);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);

  useEffect(() => {
    floatingPanelEnabledRef.current = Boolean(profile.floatingPanelEnabled);
  }, [profile.floatingPanelEnabled]);

  const markFloatingPanelAutoPaused = useCallback(
    (paused: boolean) => {
      fpAutoDeactivatedRef.current = paused;
      if (!user?.uid) return;
      try {
        const key = `vortex_fp_autopause_${user.uid}`;
        if (paused) window.localStorage.setItem(key, '1');
        else window.localStorage.removeItem(key);
      } catch {
        // ignore
      }
    },
    [user?.uid]
  );

  const triggerFloatingPanelRefocus = useCallback(() => {
    if (!floatingPanelEnabledRef.current) return;
    if (floatingRefocusTimerRef.current !== null) {
      window.clearTimeout(floatingRefocusTimerRef.current);
      floatingRefocusTimerRef.current = null;
    }
    setFloatingPanelTransitioning(true);
    floatingRefocusTimerRef.current = window.setTimeout(() => {
      floatingRefocusTimerRef.current = null;
      setFloatingPanelTransitioning(false);
    }, 180);
  }, []);

  const recordRecentTrack = useCallback((entry: Omit<RecentTrackEntry, 'playedAt'>) => {
    const cleanTitle = String(entry.title || '').trim();
    if (!cleanTitle) return;
    const norm = cleanTitle.toLowerCase();
    setRecentTracks((prev) => {
      const next = [
        { ...entry, title: cleanTitle, playedAt: Date.now() },
        ...prev.filter((item) => item.title.toLowerCase() !== norm),
      ].slice(0, 20);
      recentTracksRef.current = next;
      return next;
    });
  }, []);

  useEffect(() => {
    if (!devRateLimitState) return;
    if (devRateLimitState.remainingSec <= 0) {
      const retryPrompt = devRateLimitState.prompt;
      const partial = devRateLimitState.partialOutput;
      setDevRateLimitState(null);
      if (activeTabRef.current === 'dev' && retryPrompt) {
        devAccumulatedRawRef.current = partial;
        void sendMessageCoreRef.current?.(retryPrompt);
      }
      return;
    }
    const timer = window.setTimeout(() => {
      setDevRateLimitState((prev) =>
        prev ? { ...prev, remainingSec: Math.max(0, prev.remainingSec - 1) } : null
      );
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [devRateLimitState]);

  useEffect(() => {
    if (activeTab !== 'dev' || !activeConvId) {
      setDevSavedProgress(null);
      return;
    }
    try {
      const raw = window.localStorage.getItem(`vortex_dev_progress_v1_${activeConvId}`);
      if (!raw) {
        setDevSavedProgress(null);
        return;
      }
      const parsed = JSON.parse(raw) as {
        convId: string;
        lastPrompt: string;
        completedStages: string[];
        pendingStage: string;
        updatedAt: string;
      };
      if (parsed && parsed.pendingStage) {
        setDevSavedProgress(parsed);
      } else {
        setDevSavedProgress(null);
      }
    } catch {
      setDevSavedProgress(null);
    }
  }, [activeTab, activeConvId]);

  const persistDevStageProgress = useCallback(
    (
      convId: string,
      data: { lastPrompt: string; completedStages: string[]; pendingStage: string } | null
    ) => {
      const key = `vortex_dev_progress_v1_${convId}`;
      try {
        if (!data || !data.pendingStage) {
          window.localStorage.removeItem(key);
          if (activeConvIdRef.current === convId) setDevSavedProgress(null);
          return;
        }
        const record = {
          convId,
          ...data,
          updatedAt: new Date().toISOString(),
        };
        window.localStorage.setItem(key, JSON.stringify(record));
        if (activeConvIdRef.current === convId) setDevSavedProgress(record);
      } catch {
        // ignore storage errors
      }
    },
    []
  );

  const handleChangeLanguage = useCallback((nextLang: AppLanguage) => {
    setLanguage(nextLang);
    saveLanguage(nextLang);
  }, []);

  const handleChangePreferredMusicPlatform = useCallback((platform: MusicPlatformPreference) => {
    setPreferredMusicPlatform(platform);
    try {
      window.localStorage.setItem('vortex_preferred_music_platform', platform);
    } catch {
      // ignore storage errors
    }
  }, []);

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

  const refreshSpotifyStatus = useCallback(async () => {
    try {
      const desktop = window.vortexDesktop;
      if (desktop?.isDesktop && desktop.spotifyStatus) {
        const st = await desktop.spotifyStatus();
        setSpotifyStatus({
          configured: Boolean(st.configured),
          connected: Boolean(st.connected),
          displayName: st.displayName || '',
          product: st.product || '',
        });
        return;
      }
      const res = await fetch('/api/spotify/status', { credentials: 'include' });
      if (res.ok) {
        const st = (await res.json()) as {
          configured?: boolean;
          connected?: boolean;
          displayName?: string;
          product?: string;
        };
        setSpotifyStatus({
          configured: Boolean(st.configured),
          connected: Boolean(st.connected),
          displayName: st.displayName || '',
          product: st.product || '',
        });
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (!user) return;
    void refreshSpotifyStatus();
    const onMsg = (evt: MessageEvent) => {
      if (evt.origin !== window.location.origin) return;
      if (evt.data && evt.data.type === 'OAUTH_AUTH_SUCCESS' && evt.data.provider === 'spotify') {
        void refreshSpotifyStatus();
        showToast('Spotify conectado com sucesso.');
      }
    };
    window.addEventListener('message', onMsg);
    const desktopUnsub = window.vortexDesktop?.onSpotifyAuthChange?.((st) => {
      setSpotifyStatus((prev) => ({
        ...prev,
        connected: Boolean(st.connected),
        displayName: st.displayName || prev.displayName || '',
        product: st.product || prev.product || '',
      }));
      if (st.connected) {
        showToast('Spotify conectado com sucesso.');
      }
    });
    return () => {
      window.removeEventListener('message', onMsg);
      desktopUnsub?.();
    };
  }, [refreshSpotifyStatus, showToast, user]);

  const handleSpotifyLogin = useCallback(async () => {
    setSpotifyBusy(true);
    try {
      const desktop = window.vortexDesktop;
      if (desktop?.isDesktop && desktop.spotifyLogin) {
        const res = await desktop.spotifyLogin();
        if (!res.ok) {
          showToast(res.error || 'Não foi possível iniciar o login do Spotify.', 'error');
        } else {
          showToast('Autorize o Spotify no navegador padrão e volte para o app.');
        }
        return;
      }
      const r = await fetch('/api/spotify/auth/url', { credentials: 'include' });
      const data = (await r.json()) as { url?: string; error?: string };
      if (!r.ok || !data.url) {
        showToast(data.error || 'Spotify OAuth não configurado no servidor.', 'error');
        return;
      }
      const popup = window.open(data.url, 'vortex_spotify_oauth', 'width=520,height=720');
      if (!popup) {
        showToast('Permita pop-ups para concluir o login no Spotify.', 'error');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao conectar Spotify.', 'error');
    } finally {
      setSpotifyBusy(false);
    }
  }, [showToast]);

  const handleSpotifyLogout = useCallback(async () => {
    setSpotifyBusy(true);
    try {
      const desktop = window.vortexDesktop;
      if (desktop?.isDesktop && desktop.spotifyLogout) {
        await desktop.spotifyLogout();
      } else {
        await fetch('/api/spotify/logout', { method: 'POST', credentials: 'include' });
      }
      await refreshSpotifyStatus();
      showToast('Spotify desconectado.');
    } finally {
      setSpotifyBusy(false);
    }
  }, [refreshSpotifyStatus, showToast]);

  useEffect(() => {
    const fallbackTimer = window.setTimeout(() => {
      setAuthReady(true);
    }, 6000);
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      window.clearTimeout(fallbackTimer);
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
    return () => {
      window.clearTimeout(fallbackTimer);
      unsub();
    };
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
      .then((s) => {
        setExtensionConnected(Boolean(s.connected));
        setExtensionConnectedVersion(s.connectedVersion || '');
        setExtensionNeedsReload(Boolean(s.needsReload));
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const desktop = window.vortexDesktop;
    if (!desktop?.isDesktop) return;
    checkExtensionStatus();
    if (desktop.getMusicState) {
      desktop
        .getMusicState()
        .then((st) => {
          if (st) {
            setCurrentMusicState(st);
            setMusicStatusLabel(st.playing ? 'Tocando' : '');
          }
        })
        .catch(() => {});
    }
    const timer = window.setInterval(checkExtensionStatus, 3000);
    const unsub = desktop.onExtensionStatusChange?.((status) => {
      setExtensionConnected(Boolean(status.connected));
      setExtensionConnectedVersion(status.connectedVersion || '');
      setExtensionNeedsReload(Boolean(status.needsReload));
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
    const unsubHist = desktop.onActionHistoryUpdate?.((list) => {
      if (Array.isArray(list)) setActionHistory(list);
    });
    const unsubProg = desktop.onActionProgress?.((prog) => {
      if (prog.status === 'done') {
        setActionLiveProgress(null);
      } else {
        setActionLiveProgress(prog);
      }
    });
    return () => {
      unsubHist?.();
      unsubProg?.();
    };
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
      cancelActiveWorkspaceSession();
      resetDevWorkspaceUi();
      devProjectsByConvRef.current = {};
      lastTabConvIdRef.current = { chat: null, dev: null };
      setProfile(DEFAULT_PROFILE);
      setApiKeys({});
      setPermissions([]);
      setConversations([]);
      setActiveConvId(null);
      activeConvIdRef.current = null;
      messagesRef.current = [];
      setMessages([]);
      fpAutoDeactivatedRef.current = false;
      if (floatingRefocusTimerRef.current !== null) {
        window.clearTimeout(floatingRefocusTimerRef.current);
        floatingRefocusTimerRef.current = null;
      }
      setFloatingPanelTransitioning(false);
      bgLiveHistoryRuntimeRef.current = [];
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
          const loadedProf = {
            ...profileRes.value,
            sphereColor: normalizeHexColor(profileRes.value.sphereColor, loadSavedSphereColor()),
            continuousListening: Boolean(profileRes.value.continuousListening),
          };
          saveSphereColorLocally(loadedProf.sphereColor);
          saveContinuousListeningLocally(loadedProf.continuousListening);
          setProfile(loadedProf);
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
          conversationsRef.current = convsRes.value;
          const currentTabMode = activeTabRef.current;
          const initialConv =
            convsRes.value.find(
              (c) => (c.mode === 'dev' ? 'dev' : 'chat') === currentTabMode
            ) || null;
          const nextId = initialConv ? initialConv.id : null;
          lastTabConvIdRef.current[currentTabMode] = nextId;
          activeConvIdRef.current = nextId;
          setActiveConvId(nextId);
          if (!nextId) {
            messagesRef.current = [];
            setMessages([]);
          }
          if (currentTabMode === 'dev') {
            void syncDevProjectForConversation(initialConv);
          }
          try {
            fpAutoDeactivatedRef.current =
              window.localStorage.getItem(`vortex_fp_autopause_${user.uid}`) === '1';
          } catch {
            fpAutoDeactivatedRef.current = false;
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
    void desktop.setFloatingPanel(Boolean(profile.floatingPanelEnabled && !floatingPanelTransitioning));
    void desktop.setBackgroundMode(profile.runInBackground);
  }, [floatingPanelTransitioning, profile.floatingPanelEnabled, profile.runInBackground, user]);

  useEffect(() => {
    const desktop = window.vortexDesktop;
    if (!desktop?.isDesktop || !desktop.syncFloatingState || !user) return;
    desktop.syncFloatingState({
      hasVision: profile.activeModelHasVision,
      liveScreenActive,
      status: bgVoiceReconnecting ? 'reconnecting' : bgVoiceStatus,
      audioLevel: bgVoiceLevel,
      note: bgVoiceNote,
      sphereColor: normalizeHexColor(profile.sphereColor, DEFAULT_SPHERE_COLOR),
      continuousListening: Boolean(profile.continuousListening),
      micActive: !bgMicMuted && (bgVoiceStatus === 'listening' || bgWakeMicActive),
      micMuted: bgMicMuted,
      reconnecting: bgVoiceReconnecting,
      warning: bgVoiceWarning,
    });
  }, [
    bgMicMuted,
    bgVoiceLevel,
    bgVoiceNote,
    bgVoiceReconnecting,
    bgVoiceStatus,
    bgVoiceWarning,
    bgWakeMicActive,
    liveScreenActive,
    profile.activeModelHasVision,
    profile.continuousListening,
    profile.sphereColor,
    user,
  ]);

  useEffect(() => {
    if (!user || !activeConvId) {
      messagesRef.current = [];
      setMessages([]);
      return;
    }
    if (skipNextLoadConvIdRef.current === activeConvId) {
      skipNextLoadConvIdRef.current = null;
      return;
    }
    if (sendingRef.current) return;

    const sessionAtLoad = workspaceSessionRef.current;
    const convAtLoad = activeConvId;
    messagesRef.current = [];
    setMessages([]);
    let cancelled = false;
    (async () => {
      try {
        const list = await loadMessages(user.uid, convAtLoad);
        if (
          cancelled ||
          sessionAtLoad !== workspaceSessionRef.current ||
          activeConvIdRef.current !== convAtLoad
        ) {
          return;
        }
        messagesRef.current = list;
        setMessages(list);
      } catch (err) {
        if (
          !cancelled &&
          sessionAtLoad === workspaceSessionRef.current &&
          activeConvIdRef.current === convAtLoad
        ) {
          showToast(err instanceof Error ? err.message : 'Erro ao carregar mensagens.', 'error');
        }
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

  const restoreFloatingPanelAfterEmptyIfNeeded = useCallback(() => {
    if (fpAutoDeactivatedRef.current) {
      markFloatingPanelAutoPaused(false);
      void handleUpdateProfile({ floatingPanelEnabled: true });
      return true;
    }
    return false;
  }, [handleUpdateProfile, markFloatingPanelAutoPaused]);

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
      if (window.vortexDesktop?.isDesktop && window.vortexDesktop.saveProviderKey) {
        const enc = await window.vortexDesktop.saveProviderKey({
          providerId: providerId === 'gemini_voice' ? 'free_gemini' : providerId,
          apiKey,
          items,
        });
        if (!enc.ok) {
          showToast(enc.error || 'Erro ao salvar chave criptografada no sistema.', 'error');
        }
      }
      const saved = await saveApiKeyRecord(user.uid, providerId, apiKey, items);
      setApiKeys((prev) => ({ ...prev, [providerId]: saved }));
    },
    [showToast, user]
  );

  const handleRemoveApiKey = useCallback(
    async (providerId: ApiKeyProviderId) => {
      if (!user) return;
      if (window.vortexDesktop?.isDesktop && window.vortexDesktop.removeProviderKey) {
        await window.vortexDesktop.removeProviderKey(
          providerId === 'gemini_voice' ? 'free_gemini' : providerId
        );
      }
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
      liveScreenRef.current = false;
      setLiveScreenActive(false);
      showToast('Visão de tela ao vivo desligada.');
      return;
    }

    const res = await startLiveScreenShare(() => {
      liveScreenRef.current = false;
      setLiveScreenActive(false);
    });
    if (!res.ok) {
      showToast(res.error || 'Não foi possível ativar a tela ao vivo.', 'error');
      return;
    }
    liveScreenRef.current = true;
    setLiveScreenActive(true);
    showToast('Câmera verde ativa! A IA agora vê sua tela ao vivo.');
  }, [liveScreenActive, profile.activeModelHasVision, showToast]);

  const activateLiveScreenAutomatically = useCallback(async (): Promise<{
    ok: boolean;
    base64?: string;
    dataUrl?: string;
    error?: string;
  }> => {
    if (!profile.activeModelHasVision) {
      return {
        ok: false,
        error: 'Bloqueado: o modelo selecionado não possui visão. Escolha um modelo com visão nas configurações.',
      };
    }
    if (!liveScreenRef.current) {
      const started = await startLiveScreenShare(() => {
        liveScreenRef.current = false;
        setLiveScreenActive(false);
      });
      if (!started.ok) {
        return { ok: false, error: started.error || 'Não foi possível ativar a câmera de tela.' };
      }
      liveScreenRef.current = true;
      setLiveScreenActive(true);
    }
    const frame = await grabLiveScreenFrame();
    if (!frame.ok || !frame.base64) {
      return { ok: false, error: 'Não foi possível capturar a imagem da tela agora.' };
    }
    return { ok: true, base64: frame.base64, dataUrl: frame.dataUrl };
  }, [profile.activeModelHasVision]);

  const deactivateLiveScreenAutomatically = useCallback(() => {
    if (liveScreenRef.current) {
      stopLiveScreenShare();
      liveScreenRef.current = false;
      setLiveScreenActive(false);
    }
  }, []);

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
      const defaultCwd =
        activeTabRef.current === 'dev' && devProjectRef.current?.path
          ? devProjectRef.current.path
          : undefined;
      return {
        ...action,
        type: 'run_command',
        title: action.title || 'Executar comando PowerShell',
        payload: action.payload.trim(),
        ...(action.cwd || defaultCwd ? { cwd: action.cwd || defaultCwd } : {}),
        ...(action.reason ? { reason: action.reason } : {}),
        ...(action.source ? { source: action.source } : {}),
        ...(action.sizeBytes ? { sizeBytes: action.sizeBytes } : {}),
        ...(action.signatureStatus ? { signatureStatus: action.signatureStatus } : {}),
      };
    }
    if (action.type === 'alarm_create' || action.type === 'alarm_list' || action.type === 'alarm_delete') {
      return {
        ...action,
        type: action.type,
        title:
          action.title ||
          (action.type === 'alarm_create'
            ? 'Criar alarme no Agendador de Tarefas'
            : action.type === 'alarm_list'
              ? 'Listar alarmes do Agendador de Tarefas'
              : 'Apagar alarme do Agendador de Tarefas'),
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

  const bgVoiceSettingsRef = useRef({
    voiceProvider: profile.voiceProvider,
    voiceId: profile.voiceId,
    apiKeys,
    language,
    fpSpeaking: t.fpSpeaking,
  });
  bgVoiceSettingsRef.current = {
    voiceProvider: profile.voiceProvider,
    voiceId: profile.voiceId,
    apiKeys,
    language,
    fpSpeaking: t.fpSpeaking,
  };

  const syncBgCompletionState = useCallback(() => {
    if (bgVoiceCancelledRef.current) return;
    if (bgActionBusyCountRef.current > 0 || bgSpeechActiveCountRef.current > 0) {
      bgMicMutedRef.current = true;
      setBgMicMuted(true);
      if (bgSpeechActiveCountRef.current === 0 && bgActionBusyCountRef.current > 0) {
        setBgVoiceStatus('thinking');
        setBgVoiceNote('Fazendo · Mic mutado');
        setBgVoiceLevel(0.28);
      }
      return;
    }

    if (bgKeepMicOpenRef.current) {
      if (bgRearmMicTimerRef.current !== null) {
        window.clearTimeout(bgRearmMicTimerRef.current);
        bgRearmMicTimerRef.current = null;
      }
      if (bgLiveClientRef.current && bgLiveStreamRef.current) {
        bgLiveStreamRef.current.getAudioTracks().forEach((tr) => {
          if (!tr.enabled) tr.enabled = true;
        });
        bgLiveEndOfTurnSentRef.current = false;
        bgLiveResetTurnVadRef.current?.();
        bgMicMutedRef.current = false;
        setBgMicMuted(false);
        setBgVoiceStatus('listening');
        setBgVoiceNote(t.fpListening);
        setBgVoiceLevel(0.2);
        return;
      }
      bgMicMutedRef.current = false;
      setBgMicMuted(false);
      setBgVoiceStatus('listening');
      setBgVoiceNote(t.fpListening);
      setBgVoiceLevel(0.18);
      if (!bgRecRef.current && !bgSpeechRecRef.current) {
        bgRearmMicTimerRef.current = window.setTimeout(() => {
          bgRearmMicTimerRef.current = null;
          if (
            bgVoiceCancelledRef.current ||
            !bgKeepMicOpenRef.current ||
            bgMicMutedRef.current ||
            bgActionBusyCountRef.current > 0 ||
            bgSpeechActiveCountRef.current > 0
          ) {
            return;
          }
          resumeBgMicListeningRef.current?.();
        }, 200);
      }
      return;
    }

    bgMicMutedRef.current = false;
    setBgMicMuted(false);
    setBgVoiceStatus('idle');
    setBgVoiceLevel(0);
    setBgVoiceNote('');
  }, [t.fpListening]);

  const beginBgActionLock = useCallback(() => {
    bgActionBusyCountRef.current += 1;
    setBgActionBusy(true);
    bgMicMutedRef.current = true;
    setBgMicMuted(true);
  }, []);

  const endBgActionLock = useCallback(() => {
    bgActionBusyCountRef.current = Math.max(0, bgActionBusyCountRef.current - 1);
    setBgActionBusy(bgActionBusyCountRef.current > 0);
    syncBgCompletionState();
  }, [syncBgCompletionState]);

  const enqueueBgSpeech = useCallback(
    (textToSpeak: string): Promise<void> => {
      const clean = String(textToSpeak || '').trim();
      if (!clean || bgVoiceCancelledRef.current) return Promise.resolve();

      bgSpeechActiveCountRef.current += 1;
      bgMicMutedRef.current = true;
      setBgMicMuted(true);

      const runTask = async () => {
        if (bgVoiceCancelledRef.current) return;
        const cfg = bgVoiceSettingsRef.current;
        const voiceKey =
          cfg.voiceProvider === 'browser'
            ? ''
            : cfg.apiKeys[cfg.voiceProvider as ApiKeyProviderId]?.apiKey || '';
        setBgVoiceStatus('speaking');
        setBgVoiceNote(cfg.fpSpeaking);
        let lastLevelTs = 0;
        await new Promise<void>((resolve) => {
          void speakText({
            text: clean,
            provider: cfg.voiceProvider,
            apiKey: voiceKey,
            voiceId: cfg.voiceId,
            language: detectTextLanguage(clean, cfg.language),
            onStart: () => {
              if (!bgVoiceCancelledRef.current) {
                setBgVoiceStatus('speaking');
                setBgVoiceNote(cfg.fpSpeaking);
              }
            },
            onAudioLevel: (lvl) => {
              if (bgVoiceCancelledRef.current) return;
              const now = performance.now();
              if (lvl === 0 || now - lastLevelTs >= 36) {
                lastLevelTs = now;
                setBgVoiceLevel(lvl);
              }
            },
            onEnd: () => resolve(),
            onError: () => resolve(),
          });
        });
      };

      const chained = bgSpeechChainRef.current.then(runTask, runTask).finally(() => {
        bgSpeechActiveCountRef.current = Math.max(0, bgSpeechActiveCountRef.current - 1);
        if (!bgVoiceCancelledRef.current) {
          setBgVoiceLevel(0);
          syncBgCompletionState();
        }
      });
      bgSpeechChainRef.current = chained;
      return chained;
    },
    [syncBgCompletionState]
  );

  const runActionAndRecordRef = useRef<
    | ((
        convId: string,
        messageId: string,
        action: VortexAction,
        statusTag: 'allowed_once' | 'allowed_always',
        options?: { announceVoice?: 'background'; screenStep?: number }
      ) => Promise<unknown>)
    | null
  >(null);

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
        verifiedInstalled?: boolean;
        openedApp?: boolean;
        openedAppDetail?: string;
        uacDenied?: boolean;
        imageBase64?: string;
        imageMimeType?: string;
      },
      fallbackSummary: string,
      retryOptions?: {
        allowRetryAction?: boolean;
        allowFollowUpAction?: boolean;
        followUpStep?: number;
        attempt?: number;
        announceVoice?: 'background';
      }
    ) => {
      if (!user) return;
      const sessionAtStart = workspaceSessionRef.current;
      const isStaleFeedback = () =>
        sessionAtStart !== workspaceSessionRef.current || activeConvIdRef.current !== convId;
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
        liveStatus: retryOptions?.allowRetryAction
          ? `Analisando falha (tentativa ${retryOptions.attempt || 1}/3)...`
          : retryOptions?.allowFollowUpAction
            ? 'Analisando tela após ação...'
            : 'Reportando resultado para a IA...',
        activityLog: [
          retryOptions?.allowRetryAction
            ? `Analisando falha (tentativa ${retryOptions.attempt || 1}/3)...`
            : retryOptions?.allowFollowUpAction
              ? 'Analisando tela após ação...'
              : 'Reportando resultado para a IA...',
        ],
      };
      if (!isStaleFeedback()) {
        setMessages((prev) => [...prev, placeholder]);
      }

      const reportText = [
        '[RESULTADO DA EXECUÇÃO NO PC]',
        `Ação: ${feedbackData.action.type}`,
        `Alvo/Comando: ${feedbackData.action.payload}`,
        feedbackData.action.installTarget ? `Programa alvo: ${feedbackData.action.installTarget}` : '',
        retryOptions?.attempt ? `Tentativa executada: ${retryOptions.attempt} de 3` : '',
        `Status: ${feedbackData.statusLabel}`,
        feedbackData.verifiedInstalled ? 'Verificação pós-instalação: CONFIRMADA no Windows.' : '',
        feedbackData.openedApp
          ? `Abertura automática do programa: ABERTO com sucesso (${feedbackData.openedAppDetail || feedbackData.action.installTarget || 'ok'}).`
          : feedbackData.verifiedInstalled
            ? `Abertura automática: não foi possível abrir automaticamente (${feedbackData.openedAppDetail || 'abra pelo Menu Iniciar'}).`
            : '',
        feedbackData.uacDenied ? 'Aviso UAC: O usuário recusou a elevação de Administrador no prompt do Windows.' : '',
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
      let retryAction: VortexAction | null = null;
      let followUpScreenAction: VortexAction | null = null;
      try {
        const isDevFeedback = activeTabRef.current === 'dev';
        const fbProvider = isDevFeedback ? devModelSelection.provider : profile.activeProvider;
        const fbModel = isDevFeedback ? devModelSelection.model : profile.activeModel;
        const activeKey =
          fbProvider === 'free_gemini'
            ? apiKeys.gemini_voice?.apiKey || ''
            : apiKeys[fbProvider as ApiKeyProviderId]?.apiKey || '';

        const recent = messagesRef.current
          .filter((m) => !m.streaming)
          .slice(-8)
          .map((m) => ({ role: m.role, content: m.content }));

        const res = await fetch('/api/ai/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            provider: fbProvider,
            model: fbModel,
            apiKey: activeKey,
            voiceMode: retryOptions?.announceVoice === 'background',
            devMode: isDevFeedback,
            isActionFeedback: true,
            allowRetryAction: Boolean(retryOptions?.allowRetryAction),
            allowFollowUpAction: Boolean(retryOptions?.allowFollowUpAction),
            installRetryAttempt: retryOptions?.attempt || 0,
            ...(feedbackData.imageBase64
              ? {
                  imageBase64: feedbackData.imageBase64,
                  imageMimeType: feedbackData.imageMimeType || 'image/jpeg',
                }
              : {}),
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
                  if (!isStaleFeedback()) {
                    setMessages((prev) =>
                      prev.map((m) => (m.id === tempId ? { ...m, content: clean } : m))
                    );
                  }
                } else if (evName === 'done') {
                  if (typeof payload.text === 'string' && payload.text.trim()) {
                    finalText = payload.text;
                  }
                  if (payload.action && typeof payload.action === 'object') {
                    const actObj = payload.action as VortexAction;
                    if (retryOptions?.allowRetryAction) {
                      retryAction = actObj;
                    } else if (retryOptions?.allowFollowUpAction && actObj.type === 'screen_control') {
                      followUpScreenAction = actObj;
                    }
                  }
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

      if (isStaleFeedback()) return;

      const normRetry = retryAction ? normalizeExecutorActionClient(retryAction) : null;
      const validRetryCmd =
        Boolean(retryOptions?.allowRetryAction) && normRetry && normRetry.type === 'run_command'
          ? {
              ...normRetry,
              installTarget: normRetry.installTarget || feedbackData.action.installTarget,
              attempt: (retryOptions?.attempt || 1) + 1,
              maxAttempts: 3,
            }
          : null;

      const nextFollowUpStep = (retryOptions?.followUpStep || 1) + 1;
      const validFollowUpScreen =
        Boolean(retryOptions?.allowFollowUpAction) &&
        followUpScreenAction &&
        followUpScreenAction.type === 'screen_control' &&
        nextFollowUpStep <= 5
          ? followUpScreenAction
          : null;

      const contentToSave = stripLiveStreamingTokens(finalText) || fallbackSummary;
      const savedMsg = await appendMessage(user.uid, convId, {
        role: 'assistant',
        content: contentToSave,
        actionStatus: validRetryCmd || validFollowUpScreen ? 'pending' : 'none',
        action: validRetryCmd || validFollowUpScreen,
      });
      if (isStaleFeedback()) return;
      setMessages((prev) => prev.map((m) => (m.id === tempId ? savedMsg : m)));

      if (retryOptions?.announceVoice === 'background' && !bgVoiceCancelledRef.current) {
        await enqueueBgSpeech(contentToSave);
      }

      if (validFollowUpScreen && window.vortexDesktop?.isDesktop) {
        const hasAlwaysScreen = permissionsRef.current.some(
          (p) => p.actionKey === 'screen_control' && p.decision === 'always'
        );
        if (hasAlwaysScreen) {
          await runActionAndRecordRef.current?.(
            convId,
            savedMsg.id,
            validFollowUpScreen,
            'allowed_always',
            {
              ...(retryOptions?.announceVoice ? { announceVoice: retryOptions.announceVoice } : {}),
              screenStep: nextFollowUpStep,
            }
          );
        } else {
          setPendingPermission({
            action: validFollowUpScreen,
            convId,
            messageId: savedMsg.id,
            sourceMeta: { tainted: false, reasons: [] },
          });
        }
        return;
      }

      // Any new retry install command ALWAYS asks for explicit new user confirmation
      if (validRetryCmd && window.vortexDesktop?.isDesktop) {
        const prep = window.vortexDesktop.prepareAction
          ? await window.vortexDesktop.prepareAction({ action: validRetryCmd })
          : { ok: true, confirmationId: undefined, blocked: false, error: undefined, safety: undefined };
        if (isStaleFeedback()) return;
        if (!prep.ok && prep.blocked) {
          await updateMessageActionStatus(user.uid, convId, savedMsg.id, 'blocked');
          if (!isStaleFeedback()) {
            setMessages((prev) =>
              prev.map((m) => (m.id === savedMsg.id ? { ...m, actionStatus: 'blocked' } : m))
            );
          }
          const blockedMsg = await appendMessage(user.uid, convId, {
            role: 'assistant',
            content: prep.error || 'Comando alternativo bloqueado pela política de segurança.',
            actionStatus: 'none',
          });
          if (!isStaleFeedback()) {
            setMessages((prev) => [...prev, blockedMsg]);
          }
        } else {
          setPendingPermission({
            action: { ...validRetryCmd, ...(prep.safety ? { safety: prep.safety } : {}) },
            convId,
            messageId: savedMsg.id,
            confirmationId: prep.confirmationId,
          });
        }
      }
    },
    [
      apiKeys,
      devModelSelection.model,
      devModelSelection.provider,
      enqueueBgSpeech,
      normalizeExecutorActionClient,
      profile.activeModel,
      profile.activeProvider,
      stripLiveStreamingTokens,
      user,
    ]
  );

  const runExecutorDesktopAction = useCallback(
    async (
      convId: string,
      messageId: string,
      action: VortexAction & { type: DesktopExecutorActionType },
      options: {
        confirmationId?: string;
        confirmed?: boolean;
        sessionReadOnlyApproved?: boolean;
        sourceMeta?: ActionSourceMeta;
        announceVoice?: 'background';
      }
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
                  : action.type === 'alarm_create' || action.type === 'alarm_list' || action.type === 'alarm_delete'
                    ? 'Alarmes pelo Agendador de Tarefas funcionam somente no aplicativo desktop Vortex Code para Windows (.exe), senhor.'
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

      if (convId && messageId && !messageId.startsWith('local-')) {
        await updateMessageActionStatus(user.uid, convId, messageId, 'running');
      }
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, actionStatus: 'running' } : m))
      );
      setRunningActionId(options.confirmationId || 'pending');
      if (action.type === 'run_command') {
        setActionLiveProgress({
          id: options.confirmationId || 'pending',
          title: action.title,
          outputTail: action.requiresUac || action.safety?.needsUac ? 'Aguardando aviso UAC do Windows...' : 'Iniciando comando...',
          elapsedMs: 0,
          status: 'running',
          requiresUac: Boolean(action.requiresUac || action.safety?.needsUac),
          cwd: action.cwd,
        });
      }

      try {
        const execRes = await desktop.executeAction({
          action,
          confirmationId: options.confirmationId,
          confirmed: options.confirmed,
          sessionReadOnlyApproved: options.sessionReadOnlyApproved,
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

        const attempt = action.attempt || 1;
        const isInstallCmd =
          action.type === 'run_command' &&
          (Boolean(action.installTarget) ||
            /(winget\s+install|msiexec|choco\s+install|scoop\s+install)/i.test(action.payload));
        const shouldRetryInstall =
          isInstallCmd &&
          !execRes.ok &&
          !execRes.stopped &&
          !execRes.blocked &&
          !execRes.uacDenied &&
          attempt < 3;

        const fallbackSummary = execRes.blocked
          ? execRes.error || 'Ação bloqueada por segurança, senhor.'
          : execRes.stopped
            ? 'Execução interrompida conforme solicitado, senhor.'
            : execRes.ok
              ? execRes.openedApp
                ? `Instalação confirmada e programa aberto no Windows, senhor.`
                : execRes.output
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
            verifiedInstalled: execRes.verifiedInstalled,
            openedApp: execRes.openedApp,
            openedAppDetail: execRes.openedAppDetail,
            uacDenied: execRes.uacDenied,
          },
          fallbackSummary,
          shouldRetryInstall
            ? { allowRetryAction: true, attempt, announceVoice: options.announceVoice }
            : options.announceVoice
              ? { announceVoice: options.announceVoice }
              : undefined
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
        if (options.announceVoice === 'background') {
          await enqueueBgSpeech(`Não consegui executar ${action.title}.`);
        }
      } finally {
        setRunningActionId(null);
        setActionLiveProgress(null);
      }
    },
    [enqueueBgSpeech, sendActionFeedbackToAi, user]
  );

  const handleStopEverything = useCallback(async () => {
    let didStop = false;
    if (autoFixTimerRef.current !== null) {
      window.clearTimeout(autoFixTimerRef.current);
      autoFixTimerRef.current = null;
      didStop = true;
    }
    if (devRateLimitTimerRef.current !== null) {
      window.clearInterval(devRateLimitTimerRef.current);
      devRateLimitTimerRef.current = null;
      didStop = true;
    }
    if (devRateLimitState) {
      setDevRateLimitState(null);
      didStop = true;
    }
    devAutoFixAttemptRef.current = 0;
    devLastErrorSigRef.current = '';
    devSameErrorCountRef.current = 0;
    devContinueCountRef.current = 0;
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
    if (desktop?.isDesktop && desktop.devStopRun && devRunState.status === 'running') {
      try {
        const res = await desktop.devStopRun();
        if (res.stopped) didStop = true;
      } catch {
        // ignore
      }
    }
    if (didStop) {
      showToast('Execução interrompida, senhor.');
    }
  }, [runningActionId, devRunState.status, devRateLimitState, showToast]);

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
      statusTag: 'allowed_once' | 'allowed_always',
      options?: { announceVoice?: 'background'; screenStep?: number }
    ) => {
      if (!user) return;
      const isMusicAct =
        action.type === 'play_music' ||
        action.type === 'spotify_play' ||
        action.type === 'youtube_play' ||
        action.type === 'youtube_music_play' ||
        action.type === 'deezer_play' ||
        action.type === 'soundcloud_play' ||
        action.type === 'music_control';

      if (isMusicAct) {
        setMusicStatusLabel('Procurando...');
        await updateMessageActionStatus(user.uid, convId, messageId, 'running');
        setMessages((prev) =>
          prev.map((m) => (m.id === messageId ? { ...m, actionStatus: 'running' } : m))
        );
      }

      const t0 = Date.now();
      const result = await executeVortexAction(action, {
        excludeTracks: recentTracksRef.current.map((r) => r.title),
        preferredPlatform: preferredMusicPlatform,
        activePlatform: activeMusicPlatformRef.current,
      });
      const elapsedMs = Date.now() - t0;

      if (isMusicAct) {
        if (result.ok && result.playing) {
          setMusicStatusLabel('Tocando');
          if (result.source && result.source !== 'none') {
            setActiveMusicPlatform(result.source);
          }
          if (result.title) {
            setCurrentMusicState({
              title: result.title,
              artist: result.artist,
              source: result.source || 'none',
              playing: true,
              updatedAt: Date.now(),
            });
            recordRecentTrack({
              title: result.title,
              artist: result.artist,
              source: result.source || 'none',
              query: action.payload,
            });
          }
        } else if (result.playing === false || !result.ok) {
          setMusicStatusLabel('');
        }
      }

      if (
        !result.ok &&
        isMusicAct &&
        /extens[aã]o|conectad/i.test(result.summary)
      ) {
        showToast(`Extensão desconectada. Abra Configurações → Extensão (v${EXTENSION_VERSION}).`, 'error');
      }

      const finalStatus = result.ok ? 'executed' : 'failed';
      await updateMessageActionStatus(user.uid, convId, messageId, finalStatus);
      setMessages((prev) =>
        prev.map((m) => (m.id === messageId ? { ...m, actionStatus: finalStatus } : m))
      );

      if (isMusicAct) {
        const timingLog = [...formatTimingsSummary(result.timings), `Total ação: ${elapsedMs}ms`];
        const saved = await appendMessage(user.uid, convId, {
          role: 'assistant',
          content: result.summary,
          actionStatus: 'none',
        });
        setMessages((prev) => [...prev, { ...saved, activityLog: timingLog }]);
        if (options?.announceVoice === 'background') {
          await enqueueBgSpeech(result.summary);
        }
      } else {
        const postScreenB64 =
          action.type === 'screen_control' && result.dataUrl
            ? result.dataUrl.split(',')[1] || ''
            : '';
        await sendActionFeedbackToAi(
          convId,
          {
            action,
            statusLabel: result.ok ? 'sucesso' : 'erro',
            ok: result.ok,
            output: result.ok ? result.summary : '',
            error: result.ok ? '' : result.summary,
            durationMs: elapsedMs,
            ...(postScreenB64
              ? { imageBase64: postScreenB64, imageMimeType: 'image/jpeg' }
              : {}),
          },
          result.summary,
          {
            ...(options?.announceVoice ? { announceVoice: options.announceVoice } : {}),
            ...(action.type === 'screen_control' && result.ok && postScreenB64
              ? { allowFollowUpAction: true, followUpStep: options?.screenStep || 1 }
              : {}),
          }
        );
      }

      if (statusTag === 'allowed_always') {
        showToast(`"${action.title}" salvo como Permitir para sempre.`);
      }
      return result;
    },
    [enqueueBgSpeech, preferredMusicPlatform, recordRecentTrack, sendActionFeedbackToAi, showToast, user]
  );
  runActionAndRecordRef.current = runActionAndRecord;

  const handlePermissionDecision = useCallback(
    async (decision: 'always' | 'once' | 'session_read' | 'deny', reason?: string) => {
      if (!pendingPermission || !user) return;
      const { action, convId, messageId, confirmationId, sourceMeta } = pendingPermission;
      setPendingPermission(null);

      const normalized = normalizeExecutorActionClient(action);

      if (decision === 'deny') {
        const cancelReason = reason || 'Cancelado pelo senhor.';
        if (confirmationId && window.vortexDesktop?.cancelPendingAction) {
          await window.vortexDesktop.cancelPendingAction(confirmationId, cancelReason);
        }
        if (convId && messageId && !messageId.startsWith('local-')) {
          await updateMessageActionStatus(user.uid, convId, messageId, 'denied');
        }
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
        const enableReadOnlySession =
          decision === 'session_read' &&
          normalized.type === 'run_command' &&
          Boolean(action.safety?.isReadOnly) &&
          !action.safety?.requiresAlwaysConfirm &&
          !action.safety?.needsUac;
        if (enableReadOnlySession && activeTabRef.current === 'dev' && window.vortexDesktop?.isDesktop) {
          devReadOnlySessionRef.current = true;
          setDevReadOnlySession(true);
          void window.vortexDesktop.devSetReadOnlySession?.(true);
          showToast('Leitura segura liberada apenas nesta sessão da aba Dev.');
        }
        await runExecutorDesktopAction(convId, messageId, normalized, {
          confirmationId,
          confirmed: true,
          sessionReadOnlyApproved: enableReadOnlySession,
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
    async (rawText: string, options?: { voiceMode?: boolean; backgroundVoice?: boolean }) => {
      if (!user || sendingRef.current) return;
      const isVoiceMode = Boolean(options?.voiceMode);
      const isBackgroundVoice = Boolean(options?.backgroundVoice);
      const text = rawText.trim();
      const uploadedAttachment = isVoiceMode || isBackgroundVoice ? null : attachment;
      let currentAttachment = uploadedAttachment;
      const hasUploadedFile = Boolean(uploadedAttachment);

      if (!text && !currentAttachment && !(liveScreenRef.current && profile.activeModelHasVision)) {
        return;
      }

      // Lock synchronously BEFORE any await to prevent double-submit / double API calls!
      const requestSessionId = workspaceSessionRef.current;
      const requestTab = activeTabRef.current;
      const isStaleSession = () => requestSessionId !== workspaceSessionRef.current;

      sendingRef.current = true;
      setSending(true);
      const abortController = new AbortController();
      streamAbortRef.current = abortController;
      if (!isVoiceMode && !isBackgroundVoice) {
        setInput('');
        setAttachment(null);
      }
      const isTrivialInput = !currentAttachment && isTrivialChatMessage(text);
      setCallLiveStatus(isTrivialInput ? '' : isVoiceMode ? t.statusThinkingFast : t.thinking);
      if (isVoiceMode) {
        setLastSpokenReply('');
        setVoiceCallError('');
      }
      if (isBackgroundVoice) {
        setBgVoiceStatus('thinking');
        setBgVoiceNote(t.fpThinking);
        setBgVoiceLevel(0.35);
      }

      const tempUserId = `user_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const tempAssistantId = `stream_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      let timedOutByClient = false;
      let responseTimeoutId: number | null = null;
      const clearResponseTimeout = () => {
        if (responseTimeoutId !== null) {
          window.clearTimeout(responseTimeoutId);
          responseTimeoutId = null;
        }
      };

      try {
        if (wantsStopLiveScreenView(text)) {
          deactivateLiveScreenAutomatically();
        } else if (
          !currentAttachment &&
          wantsLiveScreenView(text)
        ) {
          const autoScreen = await activateLiveScreenAutomatically();
          if (isStaleSession()) return;
          if (autoScreen.ok && autoScreen.base64) {
            currentAttachment = {
              name: 'tela-ao-vivo.jpg',
              mimeType: 'image/jpeg',
              kind: 'image',
              base64: autoScreen.base64,
              dataUrl: autoScreen.dataUrl,
            };
          } else if (autoScreen.error) {
            showToast(autoScreen.error, 'error');
          }
        } else if (!isTrivialInput && !currentAttachment && liveScreenRef.current && profile.activeModelHasVision) {
          // NEVER grab live screen for trivial greetings ("oi", "hello", etc.)!
          const liveFrame = await grabLiveScreenFrame();
          if (isStaleSession()) return;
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

        const isDevMode = requestTab === 'dev' && !isVoiceMode;

        // If user just replied with a platform after we asked "which platform?"
        const standalonePlat = !isDevMode ? detectStandalonePlatformReply(userText) : undefined;
        const pendingMusic = pendingMusicPlatformQuestionRef.current;
        if (standalonePlat) {
          setActiveMusicPlatform(standalonePlat);
        }
        const instantCmd =
          standalonePlat && pendingMusic
            ? {
                kind: 'play_suggestion' as const,
                query: pendingMusic.query,
                platformOverride: standalonePlat,
              }
            : !isDevMode && !currentAttachment && window.vortexDesktop?.isDesktop
              ? parseInstantMusicCommand(userText, lastMusicSuggestionRef.current)
              : null;
        if (standalonePlat && pendingMusic) {
          pendingMusicPlatformQuestionRef.current = null;
        }

        if (instantCmd) {
          const tFast = Date.now();
          let convIdFast = activeConvIdRef.current;
          if (!convIdFast) {
            const created = await createConversation(
              user.uid,
              userText.slice(0, 48),
              profile.activeProvider,
              profile.activeModel,
              { mode: 'chat' }
            );
            if (isStaleSession()) return;
            convIdFast = created.id;
            lastTabConvIdRef.current.chat = convIdFast;
            skipNextLoadConvIdRef.current = convIdFast;
            activeConvIdRef.current = convIdFast;
            setConversations((prev) => [created, ...prev]);
            setActiveConvId(convIdFast);
            restoreFloatingPanelAfterEmptyIfNeeded();
          }
          const isViewingFastConv =
            activeTabRef.current === 'chat' && activeConvIdRef.current === convIdFast;

          const savedUser = await appendMessage(user.uid, convIdFast, {
            role: 'user',
            content: userText,
          });
          if (isStaleSession()) return;
          const pendingPlaceholder: ChatMessage = {
            id: tempAssistantId,
            ownerId: user.uid,
            role: 'assistant',
            content: instantCmd.kind === 'play_suggestion' ? 'Procurando...' : '',
            hasAttachment: false,
            attachmentName: '',
            actionStatus: 'none',
            actionType: '',
            actionTitle: '',
            actionPayload: '',
            streaming: true,
            liveStatus: instantCmd.kind === 'play_suggestion' ? 'Procurando...' : 'Executando...',
          };
          if (isViewingFastConv) {
            messagesRef.current = [...messagesRef.current.filter((m) => !m.streaming), savedUser];
            setMessages([...messagesRef.current, pendingPlaceholder]);
          }

          let replyText = '';
          let stepLogs: string[] = [];
          const speakPreConfirm =
            isBackgroundVoice && instantCmd.kind === 'play_suggestion' && instantCmd.query
              ? enqueueBgSpeech('Procurando e colocando agora, senhor.')
              : null;

          if (instantCmd.kind === 'control' && instantCmd.controlAction && window.vortexDesktop?.musicControl) {
            const res = await window.vortexDesktop.musicControl(instantCmd.controlAction);
            if (res.ok) {
              const nextState: MusicState = {
                title: res.title || currentMusicStateRef.current?.title || '',
                artist: res.artist || currentMusicStateRef.current?.artist || '',
                source: res.source || currentMusicStateRef.current?.source || 'none',
                playing:
                  typeof res.playing === 'boolean'
                    ? res.playing
                    : Boolean(currentMusicStateRef.current?.playing),
                volume: res.volume ?? currentMusicStateRef.current?.volume,
                muted: res.muted ?? currentMusicStateRef.current?.muted,
                repeat: res.repeat ?? currentMusicStateRef.current?.repeat,
                url: res.url || currentMusicStateRef.current?.url || '',
                updatedAt: Date.now(),
              };
              setCurrentMusicState(nextState);
              setMusicStatusLabel(nextState.playing ? 'Tocando' : '');
            }
            replyText = formatMusicControlReply(instantCmd.controlAction, res, currentMusicStateRef.current);
            stepLogs = [...formatTimingsSummary(res.timings), `Sem modelo · ${Date.now() - tFast}ms`];
          } else if (instantCmd.kind === 'play_suggestion' && instantCmd.query && window.vortexDesktop?.playMusic) {
            setMusicStatusLabel('Procurando...');
            const targetPlatform =
              instantCmd.platformOverride ||
              detectMusicPlatformOverride(userText) ||
              activeMusicPlatformRef.current ||
              (preferredMusicPlatform !== 'ask' ? preferredMusicPlatform : null);
            if (!targetPlatform) {
              pendingMusicPlatformQuestionRef.current = { query: instantCmd.query };
              setMusicStatusLabel('');
              replyText =
                'Em qual plataforma deseja ouvir: Spotify, YouTube, YouTube Music, Deezer ou SoundCloud?';
              stepLogs = [`Aguardando plataforma · ${Date.now() - tFast}ms`];
            } else {
              const res = await window.vortexDesktop.playMusic({
                platform: targetPlatform,
                query: instantCmd.query,
                newTab: instantCmd.newTab,
                excludeTracks: recentTracksRef.current.map((r) => r.title),
              });
              if (res.ok && res.confirmed) {
                const title = res.title || instantCmd.query;
                const finalSrc = (res.source !== 'none' ? res.source : targetPlatform) as MusicPlatform;
                setActiveMusicPlatform(finalSrc);
                setCurrentMusicState({
                  title,
                  artist: res.artist,
                  source: finalSrc,
                  playing: true,
                  url: res.url,
                  updatedAt: Date.now(),
                });
                recordRecentTrack({
                  title,
                  artist: res.artist,
                  source: finalSrc,
                  query: instantCmd.query,
                });
                setMusicStatusLabel('Tocando');
                const viaNote = res.via === 'spotify_api' ? ' (via API oficial)' : '';
                replyText = `Tocando **${title}**${res.artist ? ` — ${res.artist}` : ''} no ${MUSIC_PLATFORM_LABELS[finalSrc] || finalSrc}${viaNote}.`;
              } else {
                setMusicStatusLabel('');
                replyText = res.error || `Não consegui tocar "${instantCmd.query}" no ${MUSIC_PLATFORM_LABELS[targetPlatform]}.`;
              }
              stepLogs = [...formatTimingsSummary(res.timings), `Sem modelo · ${Date.now() - tFast}ms`];
            }
          }

          if (speakPreConfirm) void speakPreConfirm;

          const savedReply = await appendMessage(user.uid, convIdFast, {
            role: 'assistant',
            content: replyText,
            actionStatus: 'none',
          });
          if (isStaleSession()) return;
          const completedReply: ChatMessage = { ...savedReply, streaming: false, activityLog: stepLogs };
          if (isViewingFastConv) {
            messagesRef.current = messagesRef.current.map((m) =>
              m.id === tempAssistantId ? completedReply : m
            );
            if (!messagesRef.current.some((m) => m.id === savedReply.id)) {
              messagesRef.current = [...messagesRef.current.filter((m) => m.id !== tempAssistantId), completedReply];
            }
            setMessages((prev) =>
              prev.map((m) => (m.id === tempAssistantId ? completedReply : m))
            );
          }
          void touchConversation(user.uid, convIdFast, {
            provider: profile.activeProvider,
            model: profile.activeModel,
          });
          if (isBackgroundVoice) {
            await enqueueBgSpeech(replyText);
          } else if (isVoiceMode && !aiCallMutedRef.current) {
            setLastSpokenReply(replyText);
            setIsPreparingAiSpeech(true);
            void speakText({
              text: replyText,
              provider: profile.voiceProvider,
              apiKey:
                profile.voiceProvider === 'browser'
                  ? ''
                  : apiKeys[profile.voiceProvider as ApiKeyProviderId]?.apiKey || '',
              voiceId: profile.voiceId,
              onStart: () => {
                setIsPreparingAiSpeech(false);
                setIsAiSpeaking(true);
              },
              onAudioLevel: (lvl) => setAiAudioLevel(lvl),
              onEnd: () => {
                setIsPreparingAiSpeech(false);
                setIsAiSpeaking(false);
                setAiAudioLevel(0);
              },
              onError: (msg) => {
                setIsPreparingAiSpeech(false);
                setIsAiSpeaking(false);
                setVoiceCallError(msg);
              },
              onVoiceFallbackToText: (reason) => setVoiceCallError(reason),
            });
          }
          setCallLiveStatus('');
          return;
        }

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
        const trivialChat = !isDevMode && !currentAttachment && isTrivialChatMessage(userText);
        const simpleAction = !isDevMode && !trivialChat && isSimpleActionPrompt(userText);

        const initialStatus = trivialChat
          ? ''
          : isDevMode
            ? 'Analisando projeto...'
            : isVoiceMode
              ? t.statusThinkingFast
              : simpleAction
                ? t.searchingStatus
                : t.thinking;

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
          activityLog: trivialChat ? [] : [initialStatus],
          thoughtSummary: '',
          sources: [],
        };

        // Show user message + live placeholder INSTANTLY (0ms) and update ref synchronously
        messagesRef.current = historySnapshot;
        setMessages([...historySnapshot, placeholderMsg]);

        const requestProvider: ChatProviderId = isDevMode
          ? devModelSelection.provider
          : profile.activeProvider;
        const activeKey =
          requestProvider === 'free_gemini'
            ? apiKeys.gemini_voice?.apiKey || ''
            : apiKeys[requestProvider as ApiKeyProviderId]?.apiKey || '';

        const currentDevProj = devProjectRef.current;

        // Build compact Dev project context (file tree + small snippets of key/recent files)
        let devProjectContext:
          | {
              name: string;
              hasFolder: boolean;
              files: string[];
              snippets: Array<{ path: string; content: string }>;
            }
          | undefined;

        if (isDevMode) {
          const allFilePaths = (currentDevProj?.files || [])
            .filter((f) => !f.isDirectory)
            .map((f) => f.path);
          const snippets: Array<{ path: string; content: string }> = [];
          if (currentDevProj) {
            const candidatePaths = Array.from(
              new Set([
                ...(devSelectedPath && allFilePaths.includes(devSelectedPath) ? [devSelectedPath] : []),
                ...allFilePaths.filter((p) => !/\.(png|jpg|jpeg|webp|gif|ico|woff2?|ttf|zip|pdf|mp3|mp4)$/i.test(p)),
              ])
            );

            for (const p of candidatePaths) {
              if (isStaleSession()) return;
              if (currentDevProj.isDesktopFolder && window.vortexDesktop?.devReadProjectFile) {
                try {
                  const rd = await window.vortexDesktop.devReadProjectFile(currentDevProj.path, p);
                  if (rd.ok && typeof rd.content === 'string') {
                    snippets.push({ path: p, content: rd.content });
                  }
                } catch {
                  // skip unreadable snippet
                }
              } else if (!currentDevProj.isDesktopFolder && webVirtualFilesRef.current[p] !== undefined) {
                snippets.push({ path: p, content: webVirtualFilesRef.current[p] });
              }
            }
          }
          devProjectContext = {
            name: currentDevProj?.name || '',
            hasFolder: Boolean(currentDevProj),
            files: allFilePaths,
            snippets,
          };
        }

        if (isStaleSession()) return;

        // Persist conversation + user message in PARALLEL with starting the AI stream
        const persistUserPromise = (async (): Promise<string | null> => {
          let targetConvId = activeConvIdRef.current;
          if (!targetConvId) {
            const title = (text || currentAttachment?.name || (isDevMode ? 'Novo projeto' : 'Nova conversa')).slice(0, 48);
            const created = await createConversation(
              user.uid,
              title,
              profile.activeProvider,
              profile.activeModel,
              {
                mode: isDevMode ? 'dev' : 'chat',
                ...(currentDevProj && isDevMode
                  ? { projectName: currentDevProj.name, projectPath: currentDevProj.path }
                  : {}),
              }
            );
            if (isStaleSession()) return null;
            targetConvId = created.id;
            if (isDevMode && currentDevProj) {
              devProjectsByConvRef.current[targetConvId] = currentDevProj;
            }
            lastTabConvIdRef.current[isDevMode ? 'dev' : 'chat'] = targetConvId;
            skipNextLoadConvIdRef.current = targetConvId;
            activeConvIdRef.current = targetConvId;
            setConversations((prev) => {
              const next = [created, ...prev];
              return next.sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
            });
            setActiveConvId(targetConvId);
            restoreFloatingPanelAfterEmptyIfNeeded();
          }

          const savedUser = await appendMessage(user.uid, targetConvId, {
            role: 'user',
            content: userText,
            hasAttachment: Boolean(currentAttachment),
            attachmentName: currentAttachment?.name || '',
            localImagePreview:
              currentAttachment?.kind === 'image' ? currentAttachment.dataUrl : undefined,
          });
          if (isStaleSession()) return null;

          setMessages((prev) => prev.map((m) => (m.id === tempUserId ? savedUser : m)));
          messagesRef.current = messagesRef.current.map((m) =>
            m.id === tempUserId ? savedUser : m
          );
          return targetConvId;
        })();

        // Sem limite artificial de tempo na aba Dev (usuário pode parar pelo botão Parar)
        if (!isDevMode) {
          responseTimeoutId = window.setTimeout(() => {
            timedOutByClient = true;
            abortController.abort();
          }, 15000);
        }

        // Aba Dev usa seleção própria e separada do Chat; modelos de voz, imagem e "lite" são bloqueados.
        if (isDevMode && !isAllowedDevModel(devModelSelection.model)) {
          throw new Error(
            `O modelo "${devModelSelection.model}" não é permitido na aba Dev. Escolha um modelo de programação no seletor da aba Dev.`
          );
        }
        const requestModel = isDevMode ? devModelSelection.model : profile.activeModel;

        // Se o modelo selecionado no Dev não tiver chave configurada, abre painel rápido para colar, verificar e pegar chave
        const hasKeyForRequest =
          requestProvider === 'free_gemini'
            ? !window.vortexDesktop?.isDesktop || Boolean(desktopAiStudioStatus.hasKey || apiKeys.gemini_voice?.apiKey)
            : Boolean(apiKeys[requestProvider as ApiKeyProviderId]?.apiKey);
        if (isDevMode && !hasKeyForRequest) {
          setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId && m.id !== tempUserId));
          setQuickKeyPrompt({
            open: true,
            provider: requestProvider,
            modelId: requestModel,
            modelName: requestModel,
            hasVision: devModelSelection.hasVision,
            resumePrompt: userText,
          });
          return;
        }

        if (isDevMode && !isStaleSession()) {
          const initProgress: DevProgressItem[] = [
            { label: t.devStagePlan, status: 'active' },
          ];
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId
                ? { ...m, devProgress: initProgress, liveStatus: t.devStagePlan }
                : m
            )
          );
        }

        // Sem limite artificial de histórico na aba Dev; em Chat e Voz preserva contexto longo da conversa
        const historyLimit = trivialChat
          ? 10
          : isDevMode
            ? historySnapshot.length
            : isVoiceMode || isBackgroundVoice || simpleAction
              ? 20
              : 24;
        const res = await fetch('/api/ai/chat/stream', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: abortController.signal,
          body: JSON.stringify({
            provider: requestProvider,
            model: requestModel,
            apiKey: activeKey,
            voiceMode: isVoiceMode || isBackgroundVoice,
            simpleAction,
            trivialChat,
            devMode: isDevMode,
            devProjectContext,
            musicContext:
              trivialChat || isDevMode
                ? undefined
                : {
                    ...(currentMusicStateRef.current || {}),
                    preferredPlatform: preferredMusicPlatform,
                    activePlatform: activeMusicPlatformRef.current || undefined,
                    recentTracks: recentTracksRef.current.slice(0, 20).map((r) => r.title),
                  },
            messages: historySnapshot
              .slice(-historyLimit)
              .map((m) => ({ role: m.role, content: m.content })),
            attachment:
              currentAttachment && !trivialChat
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
        if (isStaleSession() || !convId) return;

        if (!res.ok || !res.body) {
          throw new Error(`Falha na conexão com o servidor (HTTP ${res.status}).`);
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let streamedText = '';
        let devRawOutput = '';
        let finalThought = '';
        let finalSources: Array<{ url: string; title?: string }> = [];
        let finalActivityLog: string[] = placeholderMsg.activityLog ? [...placeholderMsg.activityLog] : [];
        let finalAction: VortexAction | null = null;
        let finalSourceMeta: ActionSourceMeta = { tainted: false, reasons: [] };
        let streamError = '';
        let streamTruncated = false;
        let streamRateLimited = false;
        let streamRetryAfterSec = 20;
        let streamMissingKey = false;

        const updatePlaceholder = (patch: Partial<ChatMessage>) => {
          if (isStaleSession()) return;
          setMessages((prev) => prev.map((m) => (m.id === tempAssistantId ? { ...m, ...patch } : m)));
        };

        while (true) {
          if (isStaleSession()) {
            try {
              await reader.cancel();
            } catch {
              // ignore
            }
            return;
          }
          const { value, done } = await reader.read();
          if (done || isStaleSession()) break;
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
              if (!trivialChat) {
                const label = String(payload.label || 'Processando...');
                if (!finalActivityLog.includes(label)) {
                  finalActivityLog = [...finalActivityLog, label];
                }
                setCallLiveStatus(label);
                updatePlaceholder({ liveStatus: label, activityLog: finalActivityLog });
              }
            } else if (eventName === 'thought') {
              const chunk = String(payload.text || '');
              if (chunk && !trivialChat) {
                finalThought += chunk;
                updatePlaceholder({ thoughtSummary: finalThought });
              }
            } else if (eventName === 'delta') {
              const chunk = String(payload.text || '');
              if (chunk) {
                clearResponseTimeout();
                streamedText += chunk;
                const displayClean = trivialChat
                  ? streamedText
                  : isDevMode
                    ? stripCodeBlocksForDevChat(streamedText)
                    : stripLiveStreamingTokens(streamedText);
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
              clearResponseTimeout();
              const rawErr = String(payload.error || 'Erro ao conversar com o modelo.');
              if (payload.missingKey === true) {
                streamMissingKey = true;
              }
              if (isDevMode && (payload.rateLimited === true || isRateLimitOrQuotaError(rawErr))) {
                streamRateLimited = true;
                const retrySec = Number(payload.retryAfterSec);
                streamRetryAfterSec = Number.isFinite(retrySec) && retrySec > 0 ? Math.min(300, Math.ceil(retrySec)) : 20;
                streamError = `${rawErr}${rawErr.includes('não trocou') ? '' : ' (O Vortex Code não trocou de modelo sozinho — aguarde ou escolha outro modelo no seletor da aba Dev.)'}`;
              } else {
                streamError = rawErr;
              }
            } else if (eventName === 'done') {
              clearResponseTimeout();
              if (typeof payload.actualModel === 'string' && payload.actualModel.trim()) {
                setActiveModelRuntime(payload.actualModel.trim());
              }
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
                finalActivityLog = trivialChat ? [] : (payload.activityLog as string[]);
              }
              if (typeof payload.thoughtSummary === 'string' && payload.thoughtSummary.trim()) {
                finalThought = payload.thoughtSummary;
              }
              if (payload.truncated === true) {
                streamTruncated = true;
              }
              if (typeof payload.devRawOutput === 'string') {
                devRawOutput = payload.devRawOutput;
              }
            }
          }
        }
        clearResponseTimeout();
        if (isStaleSession()) return;

        if (streamMissingKey && isDevMode) {
          setMessages((prev) => prev.filter((m) => m.id !== tempAssistantId));
          setQuickKeyPrompt({
            open: true,
            provider: requestProvider,
            modelId: requestModel,
            modelName: requestModel,
            hasVision: devModelSelection.hasVision,
            resumePrompt: userText,
          });
          return;
        }

        if (streamRateLimited && isDevMode) {
          const partial = devRawOutput
            ? `${devAccumulatedRawRef.current}\n${devRawOutput}`
            : devAccumulatedRawRef.current;
          devAccumulatedRawRef.current = partial;
          persistDevStageProgress(convId, {
            lastPrompt: userText,
            completedStages: ['Progresso parcial salvo'],
            pendingStage: 'Aguardando limite do provedor (429)',
          });
          setDevRateLimitState({
            provider: requestProvider,
            model: requestModel,
            prompt: userText,
            partialOutput: partial,
            remainingSec: streamRetryAfterSec,
            error: streamError,
          });
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId
                ? {
                    ...m,
                    streaming: false,
                    liveStatus: '',
                    isError: true,
                    content: `${streamError}\n\nSeu progresso foi salvo. Aguarde a contagem acima, clique em "Retomar agora", troque de modelo ou clique em "Parar".`,
                  }
                : m
            )
          );
          showToast(`Limite (429) em ${requestModel}. Aguardando ${streamRetryAfterSec}s para retomar.`, 'error');
          return;
        }

        if (streamError && !streamedText) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId
                ? {
                    ...m,
                    streaming: false,
                    liveStatus: '',
                    activityLog: [],
                    isError: true,
                    failedPrompt: userText,
                    content: `${t.cannotReplyPrefix}: ${streamError}`,
                  }
                : m
            )
          );
          showToast(streamError, 'error');
          if (isVoiceMode) {
            setVoiceCallError(streamError);
            setLastSpokenReply(`${t.cannotReplyPrefix}: ${streamError}`);
          }
          if (isBackgroundVoice) {
            await enqueueBgSpeech(`${t.cannotReplyPrefix}: ${streamError}`);
          } else if (isVoiceMode && !aiCallMutedRef.current) {
            setIsPreparingAiSpeech(true);
            void speakText({
              text: `${t.cannotReplyPrefix}: ${streamError}`,
              provider: profile.voiceProvider,
              apiKey:
                profile.voiceProvider === 'browser'
                  ? ''
                  : apiKeys[profile.voiceProvider as ApiKeyProviderId]?.apiKey || '',
              voiceId: profile.voiceId,
              language: detectTextLanguage(streamError, language),
              onStart: () => {
                setIsPreparingAiSpeech(false);
                setIsAiSpeaking(true);
              },
              onAudioLevel: (lvl) => setAiAudioLevel(lvl),
              onEnd: () => {
                setIsPreparingAiSpeech(false);
                setIsAiSpeaking(false);
                setAiAudioLevel(0);
              },
              onError: (msg) => {
                setIsPreparingAiSpeech(false);
                setIsAiSpeaking(false);
                setVoiceCallError(msg);
              },
              onVoiceFallbackToText: (reason) => setVoiceCallError(reason),
            });
          }
          return;
        }

        let appliedDevChanges: DevFileChange[] = [];
        let devProgressResult: DevProgressItem[] | undefined;
        let devCardResult: DevProjectCardData | undefined;
        let pendingAutoFixPrompt = '';
        let pendingAutoContinuePrompt = '';
        let aiText = streamedText.trim() || 'Pronto, senhor.';

        if (isDevMode && (devRawOutput || streamedText)) {
          const combinedDevRaw = devAccumulatedRawRef.current
            ? `${devAccumulatedRawRef.current}\n${devRawOutput || streamedText}`
            : devRawOutput || streamedText;
          const openTagsCount = (combinedDevRaw.match(/<vortex_file\b/gi) || []).length;
          const closeTagsCount = (combinedDevRaw.match(/<\/vortex_file>/gi) || []).length;
          const hasUnclosedFileTag = openTagsCount > closeTagsCount;
          const chunkLen = (devRawOutput || streamedText || '').length;

          if ((streamTruncated || hasUnclosedFileTag) && chunkLen > 20 && devContinueCountRef.current < 8) {
            devContinueCountRef.current += 1;
            devAccumulatedRawRef.current = combinedDevRaw;
            persistDevStageProgress(convId, {
              lastPrompt: userText,
              completedStages: [`Parte ${devContinueCountRef.current} recebida`],
              pendingStage: 'Continuando resposta cortada automaticamente...',
            });
            pendingAutoContinuePrompt =
              'Continue exatamente de onde parou, fechando o bloco <vortex_file> aberto (se houver) e entregando o restante dos arquivos completos sem repetir o que já foi concluído.';
          } else {
            devContinueCountRef.current = 0;
            devAccumulatedRawRef.current = '';
          }

          const parsedDev = parseDevFileBlocks(combinedDevRaw);
          if (parsedDev.cleanText) {
            aiText = stripCodeBlocksForDevChat(parsedDev.cleanText) || 'Pronto, senhor.';
          } else {
            aiText = stripCodeBlocksForDevChat(aiText) || 'Pronto, senhor.';
          }
          if (parsedDev.files.length > 0 && !pendingAutoContinuePrompt) {
            const currentAttempt = Math.min(3, (devAutoFixAttemptRef.current || 0) + 1);
            devProgressResult = [
              { label: t.devStagePlan, status: 'done' },
              { label: t.devStageCode, status: 'active' },
            ];
            updatePlaceholder({
              devProgress: devProgressResult,
              liveStatus: t.devStageCode,
            });

            let proj = devProjectRef.current;
            if (proj && proj.isDesktopFolder && window.vortexDesktop?.devApplyProjectChanges) {
              const applyRes = await window.vortexDesktop.devApplyProjectChanges(
                proj.path,
                parsedDev.files.map((f) => ({
                  path: f.path,
                  action: f.action,
                  content: f.content,
                }))
              );
              if (isStaleSession()) return;
              if (applyRes.ok && Array.isArray(applyRes.results)) {
                appliedDevChanges = applyRes.results;
              } else {
                showToast(applyRes.error || 'Erro ao aplicar arquivos no projeto.', 'error');
              }
              if (window.vortexDesktop.devListProjectFiles) {
                const listed = await window.vortexDesktop.devListProjectFiles(proj.path);
                if (isStaleSession()) return;
                if (listed.ok) {
                  setDevProject((prev) => {
                    const updated = prev ? { ...prev, files: listed.files } : prev;
                    if (updated) {
                      devProjectRef.current = updated;
                      devProjectsByConvRef.current[convId] = updated;
                    }
                    return updated;
                  });
                }
              }
            } else {
              // Web preview or user hasn't picked a folder yet: store inside virtual project safely
              if (!proj) {
                const virtualProj: DevProjectInfo = {
                  name: 'projeto-vortex',
                  path: 'virtual://projeto-vortex',
                  isDesktopFolder: false,
                  files: [],
                };
                proj = virtualProj;
                setDevProject(virtualProj);
                devProjectRef.current = virtualProj;
                devProjectsByConvRef.current[convId] = virtualProj;
              }
              const nextVirtual = { ...webVirtualFilesRef.current };
              const results: DevFileChange[] = [];
              for (const f of parsedDev.files) {
                const safeRel = normalizeSafeRelativePath(f.path);
                if (!safeRel) continue;
                const existed = nextVirtual[safeRel] !== undefined;
                const beforeContent = existed ? nextVirtual[safeRel] : '';
                if (f.action === 'delete') {
                  delete nextVirtual[safeRel];
                  const d = computeUnifiedDiff(beforeContent, '');
                  results.push({
                    path: safeRel,
                    action: 'delete',
                    beforeContent,
                    afterContent: '',
                    addedLines: d.added,
                    removedLines: d.removed,
                  });
                } else {
                  nextVirtual[safeRel] = f.content;
                  const d = computeUnifiedDiff(beforeContent, f.content);
                  results.push({
                    path: safeRel,
                    action: existed ? 'edit' : 'create',
                    beforeContent,
                    afterContent: f.content,
                    addedLines: d.added,
                    removedLines: d.removed,
                  });
                }
              }
              webVirtualFilesRef.current = nextVirtual;
              appliedDevChanges = results;
              const virtualEntries: DevProjectFileEntry[] = Object.keys(nextVirtual)
                .sort((a, b) => a.localeCompare(b))
                .map((p) => ({
                  path: p,
                  size: new Blob([nextVirtual[p]]).size,
                  isDirectory: false,
                }));
              setDevProject((prev) => {
                const updated = prev ? { ...prev, files: virtualEntries } : { ...proj!, files: virtualEntries };
                devProjectRef.current = updated;
                devProjectsByConvRef.current[convId] = updated;
                return updated;
              });
            }

            if (appliedDevChanges.length > 0) {
              const undoBucketKey = convId;
              const prevStack = devUndoStackByConvRef.current[undoBucketKey] || [];
              const nextStack = [...prevStack, appliedDevChanges.filter((c) => !c.error)].slice(-15);
              devUndoStackByConvRef.current[undoBucketKey] = nextStack;
              setDevUndoCount(nextStack.length);

              setDevLatestChanges((prev) => {
                const next = { ...prev };
                for (const ch of appliedDevChanges) next[ch.path] = ch;
                return next;
              });
              const firstGood = appliedDevChanges.find((c) => !c.error) || appliedDevChanges[0];
              setDevSelectedPath(firstGood.path);
              setDevSelectedContent(firstGood.afterContent || firstGood.beforeContent);
            }

            // Compile, test buttons/links, and visually review (max 3 attempts)
            devProgressResult = [
              { label: t.devStagePlan, status: 'done' },
              { label: t.devStageCode, status: 'done' },
              { label: t.devStageCompile(currentAttempt, 3), status: 'active' },
            ];
            updatePlaceholder({
              devProgress: devProgressResult,
              liveStatus: t.devStageCompile(currentAttempt, 3),
            });

            let compileRes: DevCompileResult;
            if (proj && proj.isDesktopFolder && window.vortexDesktop?.devCompileProject) {
              compileRes = await window.vortexDesktop.devCompileProject(proj.path);
            } else {
              const bundled = buildIsolatedPreviewBundle(webVirtualFilesRef.current);
              compileRes = { ...bundled, mode: 'virtual' };
            }
            if (isStaleSession()) return;

            if (compileRes.ok) {
              devAutoFixAttemptRef.current = 0;
              devLastErrorSigRef.current = '';
              devSameErrorCountRef.current = 0;
              persistDevStageProgress(convId, null);
              if (compileRes.html) {
                setDevPreviewHtml(compileRes.html);
                setDevPreviewError('');
              }
              setDevPreviewMissingNode(false);
              setDevPreviewUnknownPackages([]);
              setDevPreviewDesktopShot(compileRes.desktopScreenshot || '');
              setDevPreviewMobileShot(compileRes.mobileScreenshot || '');
              const hasTestIssues =
                Boolean(compileRes.brokenLinks?.length) ||
                Boolean(compileRes.brokenImages?.length) ||
                Boolean(compileRes.desktopOverflow) ||
                Boolean(compileRes.mobileOverflow);
              devProgressResult = [
                { label: t.devStagePlan, status: 'done' },
                { label: t.devStageCode, status: 'done' },
                { label: t.devStageCompile(currentAttempt, 3), status: 'done' },
                { label: t.devStageTest, status: hasTestIssues ? 'error' : 'done' },
                { label: t.devStageReview, status: hasTestIssues ? 'error' : 'done' },
              ];
            } else if (compileRes.missingNode || compileRes.needsPackageConfirmation) {
              devAutoFixAttemptRef.current = 0;
              devLastErrorSigRef.current = '';
              devSameErrorCountRef.current = 0;
              const errMsg =
                compileRes.errorSummaryPt ||
                compileRes.errors[0] ||
                'Confirmação necessária antes de compilar.';
              setDevPreviewError(errMsg);
              setDevPreviewMissingNode(Boolean(compileRes.missingNode));
              setDevPreviewUnknownPackages(compileRes.unknownPackages || []);
              devProgressResult = [
                { label: t.devStagePlan, status: 'done' },
                { label: t.devStageCode, status: 'done' },
                { label: t.devStageCompile(currentAttempt, 3), status: 'error' },
                { label: t.devProgressFailed, status: 'error' },
              ];
            } else if (currentAttempt < 3) {
              const errMsg =
                compileRes.errorSummaryPt ||
                compileRes.errors[0] ||
                'Erro de compilação no projeto.';
              const errSig = errMsg.trim().toLowerCase().slice(0, 180);
              if (errSig && errSig === devLastErrorSigRef.current) {
                devSameErrorCountRef.current += 1;
              } else {
                devLastErrorSigRef.current = errSig;
                devSameErrorCountRef.current = 1;
              }
              if (devSameErrorCountRef.current >= 2) {
                // Evita loop infinito: avisa o usuário que travou no mesmo erro
                devAutoFixAttemptRef.current = 0;
                const stuckMsg = `Travou no mesmo erro após tentar corrigir: ${errMsg}. Revise os detalhes, troque o modelo no seletor ou peça um ajuste manual.`;
                setDevPreviewError(stuckMsg);
                showToast('O agente travou no mesmo erro — revise ou troque de modelo.', 'error');
                persistDevStageProgress(convId, {
                  lastPrompt: userText,
                  completedStages: ['Arquivos gerados'],
                  pendingStage: `Erro repetido: ${errMsg.slice(0, 80)}`,
                });
                devProgressResult = [
                  { label: t.devStagePlan, status: 'done' },
                  { label: t.devStageCode, status: 'done' },
                  { label: t.devStageCompile(currentAttempt, 3), status: 'error' },
                  { label: 'Travou no mesmo erro', status: 'error' },
                ];
              } else {
                const nextAttempt = currentAttempt + 1;
                devAutoFixAttemptRef.current = currentAttempt;
                devProgressResult = [
                  { label: t.devStagePlan, status: 'done' },
                  { label: t.devStageCode, status: 'done' },
                  { label: t.devStageCompile(currentAttempt, 3), status: 'error' },
                  { label: t.devProgressAutoFixing(nextAttempt, 3), status: 'active' },
                ];
                pendingAutoFixPrompt = `A compilação, teste de botões/links ou revisão visual do site falhou na tentativa ${currentAttempt}/3. Corrija o erro abaixo editando apenas os arquivos necessários:\n\nErro: ${errMsg}`;
              }
            } else {
              devAutoFixAttemptRef.current = 0;
              devLastErrorSigRef.current = '';
              devSameErrorCountRef.current = 0;
              const errMsg =
                compileRes.errorSummaryPt ||
                compileRes.errors[0] ||
                'Erro de compilação no projeto.';
              setDevPreviewError(
                `Não foi possível compilar após 3 tentativas (travou aqui): ${errMsg}`
              );
              showToast('Revisão atingiu 3 tentativas sem resolver o erro. Confira os detalhes.', 'error');
              setDevPreviewMissingNode(false);
              setDevPreviewUnknownPackages([]);
              persistDevStageProgress(convId, {
                lastPrompt: userText,
                completedStages: ['Arquivos gerados'],
                pendingStage: `Pendente correção: ${errMsg.slice(0, 80)}`,
              });
              devProgressResult = [
                { label: t.devStagePlan, status: 'done' },
                { label: t.devStageCode, status: 'done' },
                { label: t.devStageCompile(3, 3), status: 'error' },
                { label: t.devProgressFailed, status: 'error' },
              ];
            }

            const totalFileCount = proj?.isDesktopFolder
              ? Math.max(
                  appliedDevChanges.filter((c) => c.action !== 'delete').length,
                  (devProjectRef.current?.files || []).filter((f) => !f.isDirectory).length
                )
              : Object.keys(webVirtualFilesRef.current).length;

            if (!pendingAutoFixPrompt) {
              devCardResult = {
                projectName: proj?.name || 'projeto-vortex',
                fileCount: totalFileCount,
                compiledOk: compileRes.ok,
                compileError: compileRes.ok
                  ? undefined
                  : compileRes.errorSummaryPt || compileRes.errors[0] || '',
                missingNode: Boolean(compileRes.missingNode),
                needsPackageConfirmation: Boolean(compileRes.needsPackageConfirmation),
                unknownPackages: compileRes.unknownPackages || [],
                desktopScreenshot: compileRes.desktopScreenshot || undefined,
                mobileScreenshot: compileRes.mobileScreenshot || undefined,
                testedButtons: compileRes.testedButtons,
                testedLinks: compileRes.testedLinks,
                brokenImages: compileRes.brokenImages,
                brokenLinks: compileRes.brokenLinks,
                consoleErrors: compileRes.consoleErrors,
                desktopOverflow: compileRes.desktopOverflow,
                mobileOverflow: compileRes.mobileOverflow,
                canUndo: (devUndoStackByConvRef.current[convId] || []).length > 0,
                attempts: currentAttempt,
                readyAt: new Date().toISOString(),
              };
            }
          } else {
            devAutoFixAttemptRef.current = 0;
          }
          finalAction = null;
        }

        const maybeSuggestion = !isDevMode ? extractMusicSuggestionFromText(aiText) : '';
        if (maybeSuggestion) {
          lastMusicSuggestionRef.current = maybeSuggestion;
        }
        if (isVoiceMode) setLastSpokenReply(aiText);

        // Start TTS IMMEDIATELY on voice mode or background floating voice without waiting for Firestore round-trip!
        let bgInitialSpeechPromise: Promise<void> | null = null;
        if (isBackgroundVoice) {
          bgInitialSpeechPromise = enqueueBgSpeech(aiText);
        } else if (isVoiceMode && !aiCallMutedRef.current) {
          setCallLiveStatus('Gerando voz...');
          setIsPreparingAiSpeech(true);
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
              setIsPreparingAiSpeech(false);
              setIsAiSpeaking(true);
              setSpeakingMsgId(tempAssistantId);
              setCallLiveStatus('Vortex Code falando...');
            },
            onAudioLevel: (lvl) => setAiAudioLevel(lvl),
            onEnd: () => {
              setIsPreparingAiSpeech(false);
              setIsAiSpeaking(false);
              setAiAudioLevel(0);
              setSpeakingMsgId((prev) => (prev === tempAssistantId ? null : prev));
              setCallLiveStatus('');
            },
            onError: (msg) => {
              setIsPreparingAiSpeech(false);
              setIsAiSpeaking(false);
              setVoiceCallError(msg);
              showToast(msg, 'error');
            },
            onVoiceFallbackToText: (reason) => setVoiceCallError(reason),
          });
        }

        const aiMsg = await appendMessage(user.uid, convId, {
          role: 'assistant',
          content: aiText,
          action: finalAction,
          actionStatus: finalAction ? 'pending' : 'none',
        });
        if (isStaleSession()) return;

        const enrichedMsg: ChatMessage = {
          ...aiMsg,
          streaming: false,
          liveStatus: '',
          sources: finalSources,
          activityLog: finalActivityLog,
          thoughtSummary: finalThought,
          ...(appliedDevChanges.length > 0 ? { devChanges: appliedDevChanges } : {}),
          ...(devProgressResult ? { devProgress: devProgressResult } : {}),
          ...(devCardResult ? { devProjectCard: devCardResult } : {}),
        };

        setMessages((prev) => prev.map((m) => (m.id === tempAssistantId ? enrichedMsg : m)));
        messagesRef.current = messagesRef.current.map((m) =>
          m.id === tempAssistantId ? enrichedMsg : m
        );
        setSpeakingMsgId((prev) => (prev === tempAssistantId ? aiMsg.id : prev));

        void touchConversation(user.uid, convId, {
          provider: profile.activeProvider,
          model: requestModel,
        });

        if ((pendingAutoContinuePrompt || pendingAutoFixPrompt) && !isStaleSession()) {
          const nextAutoPrompt = pendingAutoContinuePrompt || pendingAutoFixPrompt;
          autoFixTimerRef.current = window.setTimeout(() => {
            autoFixTimerRef.current = null;
            if (requestSessionId !== workspaceSessionRef.current) return;
            if (activeTabRef.current !== 'dev') return;
            void sendMessageCoreRef.current?.(nextAutoPrompt);
          }, 150);
        }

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
              if (isBackgroundVoice) beginBgActionLock();
              try {
                await sendActionFeedbackToAi(
                  convId,
                  {
                    action: execAction,
                    statusLabel: 'bloqueado por segurança',
                    ok: false,
                    error: blockedSummary,
                  },
                  blockedSummary,
                  isBackgroundVoice ? { announceVoice: 'background' } : undefined
                );
              } finally {
                if (isBackgroundVoice) endBgActionLock();
              }
            } else if (!window.vortexDesktop?.isDesktop) {
              // Desktop-only: never run on web preview
              await updateMessageActionStatus(user.uid, convId, aiMsg.id, 'blocked');
              setMessages((prev) =>
                prev.map((m) => (m.id === aiMsg.id ? { ...m, actionStatus: 'blocked' } : m))
              );
              const desktopOnlyText = `Ação **${execAction.title}** disponível somente na versão desktop Windows (.exe), senhor.`;
              const desktopOnlyMsg = await appendMessage(user.uid, convId, {
                role: 'assistant',
                content: desktopOnlyText,
                actionStatus: 'none',
              });
              setMessages((prev) => [...prev, desktopOnlyMsg]);
              if (isBackgroundVoice) {
                await enqueueBgSpeech(`Ação ${execAction.title} disponível somente no aplicativo desktop Windows.`);
              }
            } else if (
              execAction.type === 'open_app' ||
              execAction.type === 'lock_screen' ||
              execAction.type === 'alarm_create' ||
              execAction.type === 'alarm_list' ||
              execAction.type === 'alarm_delete'
            ) {
              // Direct safe desktop actions: keep mic muted until BOTH initial speech and completion speech finish!
              setCallLiveStatus(`Executando: ${execAction.title}`);
              if (isBackgroundVoice) beginBgActionLock();
              try {
                await runExecutorDesktopAction(convId, aiMsg.id, execAction, {
                  sourceMeta: effectiveSourceMeta,
                  announceVoice: isBackgroundVoice ? 'background' : undefined,
                });
              } finally {
                if (isBackgroundVoice) endBgActionLock();
              }
            } else {
              // run_command, shutdown, and restart ALWAYS require explicit confirmation (30s countdown for power actions)
              const prep = window.vortexDesktop.prepareAction
                ? await window.vortexDesktop.prepareAction({
                    action: execAction,
                    sourceMeta: effectiveSourceMeta,
                  })
                : { ok: true, confirmationId: undefined, blocked: false, error: undefined, safety: undefined };

              if (!prep.ok && prep.blocked) {
                await updateMessageActionStatus(user.uid, convId, aiMsg.id, 'blocked');
                setMessages((prev) =>
                  prev.map((m) => (m.id === aiMsg.id ? { ...m, actionStatus: 'blocked' } : m))
                );
                const blockedMsg = await appendMessage(user.uid, convId, {
                  role: 'assistant',
                  content: prep.error || 'Ação bloqueada pela política de segurança.',
                  actionStatus: 'none',
                });
                setMessages((prev) => [...prev, blockedMsg]);
                if (isBackgroundVoice) {
                  await enqueueBgSpeech(prep.error || 'Ação bloqueada pela política de segurança.');
                }
              } else {
                const isInstall =
                  Boolean(execAction.installTarget) ||
                  /(winget\s+install|msiexec|choco\s+install|scoop\s+install)/i.test(execAction.payload);
                const autoAllowedReadOnly =
                  isDevMode &&
                  devReadOnlySessionRef.current &&
                  !effectiveSourceMeta.tainted &&
                  execAction.type === 'run_command' &&
                  Boolean(prep.safety?.isReadOnly) &&
                  !prep.safety?.requiresAlwaysConfirm &&
                  !prep.safety?.needsUac;
                const preparedAction: VortexAction = {
                  ...execAction,
                  ...(prep.cwd ? { cwd: prep.cwd } : {}),
                  ...(prep.safety ? { safety: prep.safety } : {}),
                  ...(isInstall ? { attempt: execAction.attempt || 1, maxAttempts: 3 } : {}),
                };
                if (autoAllowedReadOnly && preparedAction.type === 'run_command') {
                  if (isBackgroundVoice) beginBgActionLock();
                  try {
                    await runExecutorDesktopAction(
                      convId,
                      aiMsg.id,
                      preparedAction as VortexAction & { type: DesktopExecutorActionType },
                      {
                        confirmationId: prep.confirmationId,
                        confirmed: false,
                        sessionReadOnlyApproved: true,
                        sourceMeta: effectiveSourceMeta,
                        announceVoice: isBackgroundVoice ? 'background' : undefined,
                      }
                    );
                  } finally {
                    if (isBackgroundVoice) endBgActionLock();
                  }
                } else {
                  setPendingPermission({
                    action: preparedAction,
                    convId,
                    messageId: aiMsg.id,
                    confirmationId: prep.confirmationId,
                    sourceMeta: effectiveSourceMeta,
                  });
                  if (isBackgroundVoice) {
                    await enqueueBgSpeech(`Preciso da sua confirmação na tela para executar ${preparedAction.title}, senhor.`);
                  }
                }
              }
            }
          } else {
            // Other actions (open_url, play_music, 5 music platforms, music_control, close_app, etc.)
            const isDirectMusic =
              window.vortexDesktop?.isDesktop &&
              (finalAction!.type === 'play_music' ||
                finalAction!.type === 'spotify_play' ||
                finalAction!.type === 'youtube_play' ||
                finalAction!.type === 'youtube_music_play' ||
                finalAction!.type === 'deezer_play' ||
                finalAction!.type === 'soundcloud_play' ||
                finalAction!.type === 'music_control');
            const isDirectSafeOther =
              window.vortexDesktop?.isDesktop &&
              (finalAction!.type === 'open_url' || finalAction!.type === 'close_app');
            const hasAlways = permissionsRef.current.some(
              (p) => p.actionKey === finalAction!.type && p.decision === 'always'
            );
            if (effectiveSourceMeta.tainted) {
              await updateMessageActionStatus(user.uid, convId, aiMsg.id, 'blocked');
              setMessages((prev) =>
                prev.map((m) => (m.id === aiMsg.id ? { ...m, actionStatus: 'blocked' } : m))
              );
            } else if (isDirectMusic || isDirectSafeOther || hasAlways) {
              setCallLiveStatus(
                isDirectMusic ? 'Procurando...' : `Executando: ${finalAction.title}`
              );
              if (isBackgroundVoice) beginBgActionLock();
              try {
                await runActionAndRecord(
                  convId,
                  aiMsg.id,
                  finalAction,
                  'allowed_always',
                  isBackgroundVoice ? { announceVoice: 'background' } : undefined
                );
              } finally {
                if (isBackgroundVoice) endBgActionLock();
              }
            } else {
              setPendingPermission({
                action: finalAction,
                convId,
                messageId: aiMsg.id,
                sourceMeta: effectiveSourceMeta,
              });
              if (isBackgroundVoice) {
                await enqueueBgSpeech(`Confirme na tela para ${finalAction.title}, senhor.`);
              }
            }
          }
        }
        if (bgInitialSpeechPromise) {
          await bgInitialSpeechPromise;
        }
      } catch (err) {
        clearResponseTimeout();
        if (isStaleSession()) return;
        if (timedOutByClient) {
          const timeoutMsg = t.timeoutError;
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId
                ? {
                    ...m,
                    streaming: false,
                    liveStatus: '',
                    activityLog: [],
                    isError: true,
                    failedPrompt: text || rawText,
                    content: timeoutMsg,
                  }
                : m
            )
          );
          showToast(timeoutMsg, 'error');
          setCallLiveStatus('');
        } else if (err instanceof DOMException && err.name === 'AbortError') {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId
                ? {
                    ...m,
                    streaming: false,
                    liveStatus: '',
                    content: stripLiveStreamingTokens(m.content) || t.interrupted,
                  }
                : m
            )
          );
          setCallLiveStatus('');
        } else {
          const msg = err instanceof Error ? err.message : 'Erro ao enviar mensagem.';
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId
                ? {
                    ...m,
                    streaming: false,
                    liveStatus: '',
                    activityLog: [],
                    isError: true,
                    failedPrompt: text || rawText,
                    content: `${t.cannotReplyPrefix}: ${msg}`,
                  }
                : m
            )
          );
          showToast(msg, 'error');
          setCallLiveStatus('');
          if (isBackgroundVoice) {
            const isNetErr =
              !navigator.onLine || /fetch|network|timeout|offline|econn/i.test(msg);
            setBgVoiceStatus(isNetErr ? 'reconnecting' : 'error');
            setBgVoiceReconnecting(isNetErr);
            setBgVoiceNote(isNetErr ? 'Reconectando...' : 'Erro');
            setBgVoiceWarning(isNetErr ? 'Conexão caiu — reconectando...' : msg.slice(0, 56));
            window.setTimeout(() => {
              if (bgVoiceStatusRef.current === 'error') {
                setBgVoiceStatus('idle');
                setBgVoiceNote('');
              }
            }, 3200);
          }
        }
      } finally {
        clearResponseTimeout();
        if (streamAbortRef.current === abortController) streamAbortRef.current = null;
        if (!isStaleSession()) {
          sendingRef.current = false;
          setSending(false);
        }
      }
    },
    [
      apiKeys,
      attachment,
      beginBgActionLock,
      desktopAiStudioStatus.hasKey,
      devModelSelection.hasVision,
      devModelSelection.model,
      devModelSelection.provider,
      devSelectedPath,
      endBgActionLock,
      enqueueBgSpeech,
      language,
      normalizeExecutorActionClient,
      persistDevStageProgress,
      preferredMusicPlatform,
      profile.activeModel,
      profile.activeModelHasVision,
      profile.activeProvider,
      profile.voiceId,
      profile.voiceProvider,
      recordRecentTrack,
      runActionAndRecord,
      runExecutorDesktopAction,
      sendActionFeedbackToAi,
      showToast,
      stripLiveStreamingTokens,
      t.cannotReplyPrefix,
      t.fpSpeaking,
      t.fpThinking,
      t.interrupted,
      t.searchingStatus,
      t.statusThinkingFast,
      t.thinking,
      t.timeoutError,
      user,
    ]
  );

  const handleVoiceCallClose = useCallback(() => {
    stopSpeaking();
    setIsPreparingAiSpeech(false);
    setIsAiSpeaking(false);
    setAiAudioLevel(0);
    setSpeakingMsgId(null);
    setCallLiveStatus('');
    setLastSpokenReply('');
    setVoiceCallError('');
    setVoiceCallOpen(false);
  }, []);

  const handleVoiceCallSend = useCallback(
    (transcript: string) => sendMessageCore(transcript, { voiceMode: true }),
    [sendMessageCore]
  );

  const handleStopAiAudio = useCallback(() => {
    setIsPreparingAiSpeech(false);
    setIsAiSpeaking(false);
    setAiAudioLevel(0);
    setSpeakingMsgId(null);
  }, []);

  const handleExecuteLiveToolCall = useCallback(
    async (call: LiveToolCallItem): Promise<Record<string, unknown>> => {
      const desktop = window.vortexDesktop;
      const args = call.args || {};

      if (call.name === 'look_at_screen') {
        const res = await activateLiveScreenAutomatically();
        if (!res.ok || !res.base64) {
          return { ok: false, error: res.error || 'Não consegui ativar a câmera de tela.' };
        }
        return {
          ok: true,
          liveScreenActive: true,
          coordSpace: 'normalized_0_to_1000 (x=0 esquerda a 1000 direita, y=0 topo a 1000 baixo)',
          imageBase64: res.base64,
          message:
            'Câmera verde ligada e imagem atual da tela enviada. Você pode responder ou clicar/digitar com screen_click e screen_type usando coordenadas 0..1000.',
        };
      }

      if (call.name === 'stop_screen_share') {
        deactivateLiveScreenAutomatically();
        return { ok: true, liveScreenActive: false, message: 'Câmera de compartilhamento de tela desligada.' };
      }

      if (!desktop?.isDesktop) {
        return {
          ok: false,
          error: 'Esta ação funciona apenas no aplicativo desktop Windows (.exe).',
        };
      }

      if (
        (call.name === 'screen_click' ||
          call.name === 'screen_type' ||
          call.name === 'screen_key' ||
          call.name === 'screen_scroll') &&
        desktop.screenControl
      ) {
        if (!liveScreenRef.current && profile.activeModelHasVision) {
          liveScreenRef.current = true;
          setLiveScreenActive(true);
        }
        let params: {
          op: 'click' | 'double_click' | 'right_click' | 'move' | 'type' | 'key' | 'hotkey' | 'scroll';
          x?: number;
          y?: number;
          text?: string;
          key?: string;
          pressEnter?: boolean;
          direction?: 'up' | 'down';
          amount?: number;
          target?: string;
        };
        if (call.name === 'screen_click') {
          const btn = String(args.button || 'left').trim().toLowerCase();
          params = {
            op: btn === 'double' ? 'double_click' : btn === 'right' ? 'right_click' : 'click',
            x: Number(args.x),
            y: Number(args.y),
            target: typeof args.target === 'string' ? args.target : undefined,
          };
        } else if (call.name === 'screen_type') {
          params = {
            op: 'type',
            text: String(args.text || ''),
            ...(typeof args.x === 'number' && Number.isFinite(args.x) ? { x: args.x } : {}),
            ...(typeof args.y === 'number' && Number.isFinite(args.y) ? { y: args.y } : {}),
            pressEnter: Boolean(args.pressEnter),
            target: typeof args.target === 'string' ? args.target : undefined,
          };
        } else if (call.name === 'screen_key') {
          params = {
            op: 'key',
            key: String(args.key || ''),
            target: typeof args.target === 'string' ? args.target : undefined,
          };
        } else {
          const dir = String(args.direction || 'down').trim().toLowerCase() === 'up' ? 'up' : 'down';
          params = {
            op: 'scroll',
            direction: dir,
            ...(typeof args.amount === 'number' && Number.isFinite(args.amount) ? { amount: args.amount } : {}),
            ...(typeof args.x === 'number' && Number.isFinite(args.x) ? { x: args.x } : {}),
            ...(typeof args.y === 'number' && Number.isFinite(args.y) ? { y: args.y } : {}),
            target: typeof args.target === 'string' ? args.target : undefined,
          };
        }
        setCallLiveStatus(params.target ? `Na tela: ${params.target}` : 'Interagindo com a tela...');
        const res = await desktop.screenControl(params);
        setCallLiveStatus('');
        const updatedB64 = res.dataUrl ? res.dataUrl.split(',')[1] || '' : '';
        if (!res.ok) {
          return { ok: false, error: res.error || 'Não foi possível executar o clique/tecla na tela.' };
        }
        return {
          ok: true,
          message: res.summary || 'Feito na tela.',
          ...(updatedB64 ? { imageBase64: updatedB64 } : {}),
        };
      }

      if (call.name === 'open_app' && desktop.executeAction) {
        const appName = String(args.appName || '').trim();
        if (!appName) return { ok: false, error: 'Nome do aplicativo vazio.' };
        setCallLiveStatus(`Abrindo ${appName}...`);
        const res = await desktop.executeAction({
          action: {
            type: 'open_app',
            title: `Abrir ${appName}`,
            payload: appName,
          },
          sourceMeta: { tainted: false, reasons: [] },
        });
        setCallLiveStatus('');
        return res.ok
          ? { ok: true, message: res.entry?.output || `${appName} aberto.` }
          : { ok: false, error: res.error || res.entry?.error || `Não foi possível abrir ${appName}.` };
      }

      if (call.name === 'lock_screen' && desktop.executeAction) {
        const res = await desktop.executeAction({
          action: {
            type: 'lock_screen',
            title: 'Bloquear tela',
            payload: 'lock',
          },
          sourceMeta: { tainted: false, reasons: [] },
        });
        return res.ok
          ? { ok: true, message: 'Tela bloqueada.' }
          : { ok: false, error: res.error || res.entry?.error || 'Falha ao bloquear a tela.' };
      }

      if (call.name === 'play_music' && desktop.playMusic) {
        const query = String(args.query || '').trim();
        if (!query) return { ok: false, error: 'Informe o nome da música ou artista.' };
        const reqPlat = String(args.platform || '').trim().toLowerCase();
        const validPlats: MusicPlatform[] = [
          'spotify',
          'youtube',
          'youtube_music',
          'deezer',
          'soundcloud',
        ];
        const platform: MusicPlatform | null = validPlats.includes(reqPlat as MusicPlatform)
          ? (reqPlat as MusicPlatform)
          : activeMusicPlatformRef.current ||
            (preferredMusicPlatform !== 'ask' ? preferredMusicPlatform : null);
        if (!platform) {
          return {
            ok: false,
            needsPlatform: true,
            error:
              'Pergunte ao usuário em qual plataforma deseja ouvir: Spotify, YouTube, YouTube Music, Deezer ou SoundCloud.',
          };
        }
        setMusicStatusLabel('Procurando...');
        setCallLiveStatus('Procurando...');
        const res = await desktop.playMusic({
          platform,
          query,
          excludeTracks: recentTracksRef.current.map((r) => r.title),
        });
        setCallLiveStatus('');
        if (res.ok && res.confirmed) {
          const title = res.title || query;
          const finalSrc = (res.source !== 'none' ? res.source : platform) as MusicPlatform;
          setActiveMusicPlatform(finalSrc);
          setCurrentMusicState({
            title,
            artist: res.artist,
            source: finalSrc,
            playing: true,
            url: res.url,
            updatedAt: Date.now(),
          });
          recordRecentTrack({ title, artist: res.artist, source: finalSrc, query });
          setMusicStatusLabel('Tocando');
          return {
            ok: true,
            playing: true,
            title,
            artist: res.artist || '',
            source: finalSrc,
            via: res.via,
          };
        }
        setMusicStatusLabel('');
        return {
          ok: false,
          playing: false,
          canAskSwitch: Boolean(res.canAskSwitch ?? true),
          requiresPremium: Boolean(res.requiresPremium),
          error: res.error || `Não consegui tocar "${query}" no ${MUSIC_PLATFORM_LABELS[platform]}.`,
        };
      }

      if (call.name === 'music_control' && desktop.musicControl) {
        const rawCmd = String(args.command || '').trim();
        const allowedCommands: readonly MusicControlAction[] = [
          'pause',
          'resume',
          'toggle',
          'next',
          'prev',
          'volume_up',
          'volume_down',
          'mute',
          'repeat',
          'restart',
          'now_playing',
        ];
        if (!allowedCommands.includes(rawCmd as MusicControlAction)) {
          return { ok: false, error: 'Comando de música inválido.' };
        }
        const res = await desktop.musicControl(rawCmd as MusicControlAction);
        if (res.ok) {
          const nextState: MusicState = {
            title: res.title || currentMusicStateRef.current?.title || '',
            artist: res.artist || currentMusicStateRef.current?.artist || '',
            source: res.source || currentMusicStateRef.current?.source || 'none',
            playing:
              typeof res.playing === 'boolean'
                ? res.playing
                : Boolean(currentMusicStateRef.current?.playing),
            volume: res.volume ?? currentMusicStateRef.current?.volume,
            muted: res.muted ?? currentMusicStateRef.current?.muted,
            repeat: res.repeat ?? currentMusicStateRef.current?.repeat,
            url: res.url || currentMusicStateRef.current?.url || '',
            updatedAt: Date.now(),
          };
          setCurrentMusicState(nextState);
          setMusicStatusLabel(nextState.playing ? 'Tocando' : '');
        }
        return {
          ok: res.ok,
          playing: res.playing,
          title: res.title || currentMusicStateRef.current?.title || '',
          artist: res.artist || currentMusicStateRef.current?.artist || '',
          error: res.error,
        };
      }

      if (call.name === 'alarm_create' && desktop.alarmCreate) {
        const res = await desktop.alarmCreate({
          title: String(args.title || 'Alarme Vortex Code'),
          time: String(args.time || ''),
          recurrence:
            args.recurrence === 'daily' || args.recurrence === 'weekdays'
              ? args.recurrence
              : 'once',
          date: typeof args.date === 'string' ? args.date : undefined,
        });
        return res.ok
          ? { ok: true, message: res.message || 'Alarme criado no Agendador de Tarefas.' }
          : { ok: false, error: res.error || 'Não consegui criar o alarme.' };
      }

      if (call.name === 'alarm_list' && desktop.alarmList) {
        const res = await desktop.alarmList();
        return res.ok
          ? {
              ok: true,
              alarms: res.alarms,
              message: res.alarms.length
                ? `${res.alarms.length} alarme(s) encontrado(s).`
                : 'Nenhum alarme encontrado no Agendador de Tarefas.',
            }
          : { ok: false, error: res.error || 'Erro ao listar alarmes.' };
      }

      if (call.name === 'alarm_delete' && desktop.alarmDelete) {
        const res = await desktop.alarmDelete(String(args.query || ''));
        return res.ok
          ? { ok: true, deletedCount: res.deletedCount || 0, message: res.message || 'Alarme apagado.' }
          : { ok: false, error: res.error || 'Não consegui apagar o alarme.' };
      }

      if (call.name === 'open_url') {
        const rawUrl = String(args.url || '').trim();
        if (!/^https:\/\//i.test(rawUrl)) {
          return { ok: false, error: 'Apenas endereços https:// são permitidos.' };
        }
        const execRes = await executeVortexAction({
          type: 'open_url',
          title: 'Abrir URL',
          payload: rawUrl,
        });
        return execRes.ok
          ? { ok: true, message: execRes.summary || `Abri ${rawUrl}.` }
          : { ok: false, error: execRes.summary || `Não consegui abrir ${rawUrl}.` };
      }

      if (call.name === 'close_app') {
        const appName = String(args.appName || '').trim();
        if (!appName) return { ok: false, error: 'Informe o nome do aplicativo.' };
        const execRes = await executeVortexAction({
          type: 'close_app',
          title: `Fechar ${appName}`,
          payload: appName,
        });
        return execRes.ok
          ? { ok: true, message: execRes.summary || `${appName} fechado.` }
          : { ok: false, error: execRes.summary || `Não consegui fechar ${appName}.` };
      }

      return { ok: false, error: `Ação desconhecida: ${call.name}` };
    },
    [
      activateLiveScreenAutomatically,
      deactivateLiveScreenAutomatically,
      preferredMusicPlatform,
      profile.activeModelHasVision,
      recordRecentTrack,
    ]
  );

  const handleLiveTurnComplete = useCallback(
    (userText: string, assistantText: string): Promise<void> => {
      if (!user) return Promise.resolve();
      const cleanUser = userText.trim();
      const cleanAssistant = assistantText.trim();
      if (!cleanUser && !cleanAssistant) return Promise.resolve();

      const sessionAtStart = workspaceSessionRef.current;
      const run = livePersistChainRef.current.then(async () => {
        try {
          if (sessionAtStart !== workspaceSessionRef.current) return;
          const targetMode: WorkspaceMode = activeTabRef.current;
          let convId = activeConvIdRef.current;

          if (!convId) {
            const created = await createConversation(
              user.uid,
              (cleanUser || cleanAssistant || 'Conversa por voz').slice(0, 48),
              profile.activeProvider,
              profile.activeModel,
              { mode: targetMode }
            );
            if (sessionAtStart !== workspaceSessionRef.current) return;
            convId = created.id;
            lastTabConvIdRef.current[targetMode] = convId;
            skipNextLoadConvIdRef.current = convId;
            activeConvIdRef.current = convId;
            setConversations((prev) => [created, ...prev]);
            setActiveConvId(convId);
            restoreFloatingPanelAfterEmptyIfNeeded();
          }

          const appended: ChatMessage[] = [];
          if (cleanUser) {
            const uMsg = await appendMessage(user.uid, convId, {
              role: 'user',
              content: cleanUser,
            });
            appended.push(uMsg);
          }
          if (cleanAssistant) {
            const aMsg = await appendMessage(user.uid, convId, {
              role: 'assistant',
              content: cleanAssistant,
              actionStatus: 'none',
            });
            appended.push(aMsg);
          }
          if (appended.length > 0) {
            if (
              sessionAtStart === workspaceSessionRef.current &&
              activeTabRef.current === targetMode &&
              activeConvIdRef.current === convId
            ) {
              messagesRef.current = [...messagesRef.current, ...appended];
              setMessages((prev) => [...prev, ...appended]);
            }
            void touchConversation(user.uid, convId, {
              provider: profile.activeProvider,
              model: 'gemini-4-live',
            });
          }
        } catch {
          // Ignore transient Firestore write failure so voice flow continues
        }
      });
      livePersistChainRef.current = run;
      return run;
    },
    [profile.activeModel, profile.activeProvider, restoreFloatingPanelAfterEmptyIfNeeded, user]
  );

  const cleanupBgVad = useCallback(() => {
    if (bgVadRafRef.current !== null) {
      cancelAnimationFrame(bgVadRafRef.current);
      bgVadRafRef.current = null;
    }
    if (bgVadCtxRef.current) {
      bgVadCtxRef.current.close().catch(() => {});
      bgVadCtxRef.current = null;
    }
  }, []);

  const stopBackgroundLiveSession = useCallback(() => {
    if (bgLiveLevelTimerRef.current !== null) {
      window.clearInterval(bgLiveLevelTimerRef.current);
      bgLiveLevelTimerRef.current = null;
    }
    if (bgLiveGuardTimerRef.current !== null) {
      window.clearTimeout(bgLiveGuardTimerRef.current);
      bgLiveGuardTimerRef.current = null;
    }
    if (bgLiveRafRef.current !== null) {
      cancelAnimationFrame(bgLiveRafRef.current);
      bgLiveRafRef.current = null;
    }
    if (bgLiveProcRef.current) {
      try {
        bgLiveProcRef.current.onaudioprocess = null;
        bgLiveProcRef.current.disconnect();
      } catch {
        // ignore
      }
      bgLiveProcRef.current = null;
    }
    if (bgLiveStreamRef.current) {
      bgLiveStreamRef.current.getTracks().forEach((tr) => tr.stop());
      bgLiveStreamRef.current = null;
    }
    if (bgLiveAudioCtxRef.current) {
      bgLiveAudioCtxRef.current.close().catch(() => {});
      bgLiveAudioCtxRef.current = null;
    }
    if (bgLiveClientRef.current) {
      bgLiveClientRef.current.destroy();
      bgLiveClientRef.current = null;
    }
    if (bgLivePlayerRef.current) {
      bgLivePlayerRef.current.close();
      bgLivePlayerRef.current = null;
    }
    bgLiveToolPendingRef.current = 0;
    bgLiveTurnDoneRef.current = false;
    bgLivePlayingRef.current = false;
    bgLiveEndOfTurnSentRef.current = false;
    bgLiveResetTurnVadRef.current = null;
    bgLiveUserAccRef.current = '';
    bgLiveAiAccRef.current = '';
  }, []);

  const engageBgHardwareMicMute = useCallback(() => {
    bgMicMutedRef.current = true;
    setBgMicMuted(true);
    if (bgLiveStreamRef.current) {
      bgLiveStreamRef.current.getAudioTracks().forEach((tr) => {
        if (tr.enabled) tr.enabled = false;
      });
    }
    if (bgRecRef.current?.stream) {
      bgRecRef.current.stream.getAudioTracks().forEach((tr) => {
        if (tr.enabled) tr.enabled = false;
      });
    }
  }, []);

  const handleCancelBackgroundVoice = useCallback(() => {
    bgKeepMicOpenRef.current = false;
    bgVoiceCancelledRef.current = true;
    if (bgRearmMicTimerRef.current !== null) {
      window.clearTimeout(bgRearmMicTimerRef.current);
      bgRearmMicTimerRef.current = null;
    }
    if (bgSilenceTimerRef.current !== null) {
      window.clearTimeout(bgSilenceTimerRef.current);
      bgSilenceTimerRef.current = null;
    }
    if (bgReconnectTimerRef.current !== null) {
      window.clearTimeout(bgReconnectTimerRef.current);
      bgReconnectTimerRef.current = null;
    }
    pendingBgRetryAudioRef.current = null;
    cleanupBgVad();
    stopBackgroundLiveSession();
    if (bgRecRef.current) {
      const s = bgRecRef.current;
      bgRecRef.current = null;
      s.cancel();
    }
    if (bgSpeechRecRef.current) {
      const rec = bgSpeechRecRef.current;
      bgSpeechRecRef.current = null;
      rec.onend = null;
      rec.onresult = null;
      rec.onerror = null;
      try {
        rec.abort();
      } catch {
        // ignore
      }
    }
    if (streamAbortRef.current) {
      streamAbortRef.current.abort();
      streamAbortRef.current = null;
    }
    stopSpeaking();
    bgSpeechActiveCountRef.current = 0;
    bgActionBusyCountRef.current = 0;
    setBgActionBusy(false);
    bgMicMutedRef.current = false;
    setBgMicMuted(false);
    setBgVoiceReconnecting(false);
    setBgVoiceWarning('');
    setBgVoiceStatus('idle');
    setBgVoiceLevel(0);
    setBgVoiceNote('');
  }, [cleanupBgVad, stopBackgroundLiveSession]);

  const stopBackgroundVoiceForChatSwitch = useCallback(() => {
    handleCancelBackgroundVoice();
    bgLiveHistoryRuntimeRef.current = [];
    pendingMusicPlatformQuestionRef.current = null;
  }, [handleCancelBackgroundVoice]);

  const submitRecordedBackgroundAudio = useCallback(
    async (recorded: { blob: Blob; mimeType: string }) => {
      if (bgVoiceCancelledRef.current) return;
      if (!recorded || recorded.blob.size < 300) {
        syncBgCompletionState();
        return;
      }

      if (!navigator.onLine) {
        pendingBgRetryAudioRef.current = recorded;
        engageBgHardwareMicMute();
        setBgVoiceReconnecting(true);
        setBgVoiceStatus('reconnecting');
        setBgVoiceNote('Reconectando...');
        setBgVoiceWarning('Sem internet — aguardando reconexão');
        return;
      }

      engageBgHardwareMicMute();
      setBgVoiceStatus('thinking');
      setBgVoiceNote('Mic mutado');
      setBgVoiceLevel(0.28);

      const tr = await transcribeAudioBlob({
        blob: recorded.blob,
        mimeType: recorded.mimeType,
        groqApiKey: apiKeys.groq?.apiKey || '',
        geminiApiKey: apiKeys.gemini_voice?.apiKey || '',
        preferredProvider: profile.activeProvider === 'groq' ? 'groq' : 'gemini',
        language: 'auto',
      });
      if (bgVoiceCancelledRef.current) return;

      if (!tr.ok) {
        const errMsg = tr.error || '';
        const isNetErr =
          !navigator.onLine || /fetch|network|timeout|offline|econn|http 5/i.test(errMsg);
        if (isNetErr) {
          pendingBgRetryAudioRef.current = recorded;
          setBgVoiceReconnecting(true);
          setBgVoiceStatus('reconnecting');
          setBgVoiceNote('Reconectando...');
          setBgVoiceWarning('Conexão caiu — reconectando...');
          return;
        }
        setBgVoiceStatus('error');
        setBgVoiceNote('Erro');
        setBgVoiceWarning(errMsg.slice(0, 56) || 'Falha ao transcrever');
        await enqueueBgSpeech(errMsg.slice(0, 120) || 'Não consegui entender o áudio, senhor.');
        return;
      }

      pendingBgRetryAudioRef.current = null;
      setBgVoiceReconnecting(false);
      setBgVoiceWarning('');

      if (!tr.text?.trim()) {
        syncBgCompletionState();
        return;
      }
      if (sendingRef.current) {
        setBgVoiceStatus('error');
        setBgVoiceNote('Ocupado');
        window.setTimeout(() => {
          if (bgVoiceStatusRef.current === 'error') {
            syncBgCompletionState();
          }
        }, 1800);
        return;
      }
      await sendMessageCoreRef.current?.(tr.text.trim(), { backgroundVoice: true });
      if (!bgVoiceCancelledRef.current) {
        syncBgCompletionState();
      }
    },
    [
      apiKeys.gemini_voice?.apiKey,
      apiKeys.groq?.apiKey,
      engageBgHardwareMicMute,
      enqueueBgSpeech,
      profile.activeProvider,
      syncBgCompletionState,
    ]
  );

  const startBackgroundRecordingSession = useCallback(
    async (_options?: { autoSendOnSilence?: boolean }) => {
      if (bgRecRef.current || bgSpeechRecRef.current) return;
      bgVoiceCancelledRef.current = false;
      wakeSessionRef.current?.setPaused(true);
      bgMicMutedRef.current = false;
      setBgMicMuted(false);
      setBgVoiceWarning('');
      setBgVoiceReconnecting(false);

      if (isDesktopElectron() && !apiKeys.groq?.apiKey && !apiKeys.gemini_voice?.apiKey && !desktopAiStudioStatus.hasKey) {
        bgKeepMicOpenRef.current = false;
        setBgVoiceStatus('error');
        setBgVoiceNote('Falta chave');
        setBgVoiceWarning('Adicione chave Groq ou AI Studio');
        await enqueueBgSpeech('Adicione uma chave Groq ou Google AI Studio nas configurações para usar a voz, senhor.');
        return;
      }

      const startWebSpeechFallback = (): boolean => {
        if (isDesktopElectron()) return false;
        let localTranscript = '';
        let flushed = false;
        const flushSpeechRec = () => {
          if (flushed) return;
          flushed = true;
          if (bgSilenceTimerRef.current !== null) {
            window.clearTimeout(bgSilenceTimerRef.current);
            bgSilenceTimerRef.current = null;
          }
          const rec = bgSpeechRecRef.current;
          bgSpeechRecRef.current = null;
          if (rec) {
            rec.onend = null;
            rec.onresult = null;
            rec.onerror = null;
            try {
              rec.stop();
            } catch {
              // ignore
            }
          }
          const finalTxt = localTranscript.trim();
          localTranscript = '';
          if (!finalTxt || bgVoiceCancelledRef.current) {
            syncBgCompletionState();
            return;
          }
          engageBgHardwareMicMute();
          setBgVoiceStatus('thinking');
          setBgVoiceNote('Mic mutado');
          void sendMessageCoreRef.current?.(finalTxt, { backgroundVoice: true }).finally(() => {
            if (!bgVoiceCancelledRef.current) syncBgCompletionState();
          });
        };

        const rec = createSpeechRecognizer({
          continuous: true,
          language: getSpeechLocale(language),
          onTranscript: (txt, isFinal) => {
            if (bgVoiceCancelledRef.current) return;
            localTranscript = txt;
            setBgVoiceLevel(Math.min(1, 0.32 + (txt.length % 5) * 0.14));
            if (txt.trim()) {
              if (bgSilenceTimerRef.current !== null) window.clearTimeout(bgSilenceTimerRef.current);
              bgSilenceTimerRef.current = window.setTimeout(flushSpeechRec, isFinal ? 450 : 750);
            }
          },
          onError: (msg) => {
            setBgVoiceWarning(msg.slice(0, 56));
          },
          onEnd: () => {
            flushSpeechRec();
          },
        });
        if (!rec) return false;
        bgSpeechRecRef.current = rec;
        setBgVoiceStatus('listening');
        setBgVoiceNote(t.fpListening);
        setBgVoiceLevel(0.2);
        try {
          rec.start();
          return true;
        } catch {
          bgSpeechRecRef.current = null;
          return false;
        }
      };

      const session = await startAudioRecording({
        onTrackEnded: () => {
          if (bgVoiceCancelledRef.current) return;
          cleanupBgVad();
          bgRecRef.current = null;
          setBgVoiceLevel(0);
          setBgVoiceReconnecting(true);
          setBgVoiceStatus('reconnecting');
          setBgVoiceNote('Reconectando mic...');
          setBgVoiceWarning('Mic desconectado — tentando reconectar');
          if (bgReconnectTimerRef.current !== null) {
            window.clearTimeout(bgReconnectTimerRef.current);
          }
          bgReconnectTimerRef.current = window.setTimeout(async () => {
            bgReconnectTimerRef.current = null;
            if (bgVoiceCancelledRef.current) return;
            const retrySession = await startAudioRecording({
              onAudioLevel: (l) => {
                if (!bgVoiceCancelledRef.current) setBgVoiceLevel(l);
              },
              onError: () => {
                bgKeepMicOpenRef.current = false;
                setBgVoiceReconnecting(false);
                setBgVoiceStatus('error');
                setBgVoiceNote('Mic off');
                setBgVoiceWarning('Microfone desconectado');
                window.setTimeout(() => {
                  if (bgVoiceStatusRef.current === 'error') {
                    syncBgCompletionState();
                    setBgVoiceWarning('');
                  }
                }, 3200);
              },
            });
            if (retrySession) {
              bgRecRef.current = retrySession;
              setBgVoiceReconnecting(false);
              setBgVoiceStatus('listening');
              setBgVoiceNote(t.fpListening);
              setBgVoiceWarning('Mic reconectado');
              window.setTimeout(() => {
                setBgVoiceWarning((prev) => (prev === 'Mic reconectado' ? '' : prev));
              }, 2400);
            }
          }, 1600);
        },
        onError: (msg) => {
          bgKeepMicOpenRef.current = false;
          cleanupBgVad();
          setBgVoiceStatus('error');
          setBgVoiceNote('Mic off');
          setBgVoiceWarning(msg.slice(0, 56));
          window.setTimeout(() => {
            if (bgVoiceStatusRef.current === 'error') {
              syncBgCompletionState();
              setBgVoiceWarning('');
            }
          }, 2600);
        },
      });
      if (!session || bgVoiceCancelledRef.current) {
        cleanupBgVad();
        if (!session && !bgVoiceCancelledRef.current && startWebSpeechFallback()) {
          return;
        }
        if (profile.continuousListening && !voiceCallOpen && !isAiSpeaking) {
          wakeSessionRef.current?.setPaused(false);
        }
        return;
      }

      bgRecRef.current = session;
      setBgVoiceStatus('listening');
      setBgVoiceNote(t.fpListening);
      setBgVoiceLevel(0.2);

      // Same fast Speech-Band VAD as VoiceCallModal (260Hz-3400Hz, 105ms onset, 650ms end-of-speech silence)
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          bgVadCtxRef.current = ctx;
          ctx.resume().catch(() => {});
          const src = ctx.createMediaStreamSource(session.stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          analyser.smoothingTimeConstant = 0.55;
          src.connect(analyser);
          const freqData = new Uint8Array(analyser.frequencyBinCount);

          let noiseFloor = 0.025;
          let speechDetected = false;
          let onsetStartMs = 0;
          let lastVoiceMs = 0;
          let lastUiLevelTs = 0;

          const tickVad = () => {
            if (bgVoiceCancelledRef.current || bgRecRef.current !== session || bgMicMutedRef.current) {
              return;
            }
            const now = performance.now();
            analyser.getByteFrequencyData(freqData);
            const energy = computeSpeechBandEnergy(freqData, ctx.sampleRate, analyser.fftSize);
            if (now - lastUiLevelTs >= 36) {
              lastUiLevelTs = now;
              setBgVoiceLevel(energy);
            }

            if (!speechDetected) {
              noiseFloor = Math.max(0.014, Math.min(0.11, noiseFloor * 0.95 + energy * 0.05));
            }
            const startThresh = Math.max(0.068, noiseFloor * 2.35);
            const keepThresh = Math.max(0.048, noiseFloor * 1.85);
            const thresh = speechDetected ? keepThresh : startThresh;

            if (energy > thresh) {
              if (!speechDetected) {
                if (onsetStartMs === 0) onsetStartMs = now;
                else if (now - onsetStartMs >= 105) {
                  speechDetected = true;
                  lastVoiceMs = now;
                }
              } else {
                lastVoiceMs = now;
              }
            } else {
              onsetStartMs = 0;
              if (speechDetected && now - lastVoiceMs >= 650 && bgRecRef.current === session) {
                cleanupBgVad();
                engageBgHardwareMicMute();
                bgRecRef.current = null;
                setBgVoiceStatus('thinking');
                setBgVoiceNote('Mic mutado');
                setBgVoiceLevel(0.28);
                void session.stop().then((rec) => {
                  if (rec) void submitRecordedBackgroundAudio(rec);
                  else syncBgCompletionState();
                });
                return;
              }
            }
            bgVadRafRef.current = requestAnimationFrame(tickVad);
          };
          bgVadRafRef.current = requestAnimationFrame(tickVad);
        }
      } catch {
        // Fallback: user can still stop manually with 2nd click or Ctrl+Alt+V
      }
    },
    [
      apiKeys.gemini_voice?.apiKey,
      apiKeys.groq?.apiKey,
      cleanupBgVad,
      desktopAiStudioStatus.hasKey,
      engageBgHardwareMicMute,
      enqueueBgSpeech,
      isAiSpeaking,
      language,
      profile.continuousListening,
      submitRecordedBackgroundAudio,
      syncBgCompletionState,
      t.fpListening,
      voiceCallOpen,
    ]
  );

  // Primary VoiceCall-speed Gemini Live engine for Floating Panel background voice (stays active across turns!)
  const startBackgroundLiveSession = useCallback(async () => {
    if (bgLiveClientRef.current || bgRecRef.current) return;
    bgVoiceCancelledRef.current = false;
    wakeSessionRef.current?.setPaused(true);
    bgMicMutedRef.current = false;
    setBgMicMuted(false);
    setBgVoiceWarning('');
    setBgVoiceReconnecting(false);
    bgLiveToolPendingRef.current = 0;
    bgLiveTurnDoneRef.current = false;
    bgLivePlayingRef.current = false;
    bgLiveEndOfTurnSentRef.current = false;
    bgLiveUserAccRef.current = '';
    bgLiveAiAccRef.current = '';

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
    } catch {
      bgKeepMicOpenRef.current = false;
      setBgVoiceStatus('error');
      setBgVoiceNote('Mic off');
      setBgVoiceWarning('Permita acesso ao microfone');
      window.setTimeout(() => {
        if (bgVoiceStatusRef.current === 'error') {
          syncBgCompletionState();
          setBgVoiceWarning('');
        }
      }, 2800);
      return;
    }

    if (bgVoiceCancelledRef.current) {
      stream.getTracks().forEach((tr) => tr.stop());
      return;
    }

    bgLiveStreamRef.current = stream;
    setBgVoiceStatus('listening');
    setBgVoiceNote(t.fpListening);
    setBgVoiceLevel(0.18);

    const client = new LiveCallClient();
    bgLiveClientRef.current = client;

    let speechDetected = false;
    let speechGateOpen = false;
    let onsetStartMs = 0;
    let lastVoiceMs = 0;
    let noiseFloor = 0.025;
    let pcmPreRoll: string[] = [];
    let liveReady = false;
    let fallbackTriggered = false;

    const resetTurnVad = () => {
      speechDetected = false;
      speechGateOpen = false;
      onsetStartMs = 0;
      lastVoiceMs = 0;
      pcmPreRoll = [];
      bgLiveEndOfTurnSentRef.current = false;
    };
    bgLiveResetTurnVadRef.current = resetTurnVad;

    let player!: LivePcmPlayer;

    const completeLiveTurn = () => {
      if (bgVoiceCancelledRef.current || bgLiveClientRef.current !== client) return;
      if (!bgLiveTurnDoneRef.current) return;
      bgLiveTurnDoneRef.current = false;

      if (bgLiveGuardTimerRef.current !== null) {
        window.clearTimeout(bgLiveGuardTimerRef.current);
        bgLiveGuardTimerRef.current = null;
      }

      const uText = bgLiveUserAccRef.current.trim();
      const aText = bgLiveAiAccRef.current.trim();
      bgLiveUserAccRef.current = '';
      bgLiveAiAccRef.current = '';

      if (uText) bgLiveHistoryRuntimeRef.current.push({ role: 'user', content: uText });
      if (aText) bgLiveHistoryRuntimeRef.current.push({ role: 'assistant', content: aText });
      if (bgLiveHistoryRuntimeRef.current.length > 20) {
        bgLiveHistoryRuntimeRef.current = bgLiveHistoryRuntimeRef.current.slice(-20);
      }
      if (uText || aText) {
        void handleLiveTurnComplete(uText, aText);
      }

      if (!bgKeepMicOpenRef.current) {
        stopBackgroundLiveSession();
        syncBgCompletionState();
        return;
      }

      // Release & keep microphone active and listening for the next turn!
      bgLiveStreamRef.current?.getAudioTracks().forEach((tr) => {
        if (!tr.enabled) tr.enabled = true;
      });
      resetTurnVad();
      bgMicMutedRef.current = false;
      setBgMicMuted(false);
      setBgVoiceStatus('listening');
      setBgVoiceNote(t.fpListening);
      setBgVoiceLevel(0.2);
    };

    player = new LivePcmPlayer({
      muted: false,
      onPlayingChange: (playing) => {
        bgLivePlayingRef.current = playing;
        if (bgVoiceCancelledRef.current || bgLiveClientRef.current !== client) return;
        if (playing) {
          engageBgHardwareMicMute();
          setBgVoiceStatus('speaking');
          setBgVoiceNote(t.fpSpeaking);
        } else {
          setBgVoiceLevel(0);
          if (bgLiveTurnDoneRef.current && bgLiveToolPendingRef.current === 0) {
            window.setTimeout(() => {
              if (
                bgVoiceCancelledRef.current ||
                bgLiveClientRef.current !== client ||
                bgLivePlayingRef.current ||
                player.hasActiveAudio() ||
                bgLiveToolPendingRef.current > 0
              ) {
                return;
              }
              completeLiveTurn();
            }, 220);
          } else if (bgLiveToolPendingRef.current > 0) {
            engageBgHardwareMicMute();
            setBgVoiceStatus('thinking');
            setBgVoiceNote('Fazendo · Mic mutado');
          }
        }
      },
    });
    player.unlock();
    bgLivePlayerRef.current = player;

    const fallbackToTurnMode = (reason?: string) => {
      if (fallbackTriggered || bgVoiceCancelledRef.current) return;
      fallbackTriggered = true;
      const partialUser = bgLiveUserAccRef.current.trim();
      stopBackgroundLiveSession();
      if (partialUser) {
        engageBgHardwareMicMute();
        setBgVoiceStatus('thinking');
        setBgVoiceNote('Mic mutado');
        void sendMessageCoreRef.current?.(partialUser, { backgroundVoice: true }).finally(() => {
          if (!bgVoiceCancelledRef.current) syncBgCompletionState();
        });
      } else {
        if (reason) setBgVoiceWarning(reason.slice(0, 48));
        void startBackgroundRecordingSession({ autoSendOnSilence: true });
      }
    };

    const audioTrack = stream.getAudioTracks()[0] || null;
    if (audioTrack) {
      audioTrack.addEventListener('ended', () => {
        if (bgVoiceCancelledRef.current || bgMicMutedRef.current) return;
        bgKeepMicOpenRef.current = false;
        stopBackgroundLiveSession();
        setBgVoiceStatus('error');
        setBgVoiceNote('Mic off');
        setBgVoiceWarning('Microfone desconectado');
        window.setTimeout(() => {
          if (bgVoiceStatusRef.current === 'error') {
            syncBgCompletionState();
            setBgVoiceWarning('');
          }
        }, 3000);
      });
    }

    const recentFromMessages =
      activeTabRef.current === 'chat'
        ? messagesRef.current
            .filter((m) => m.content && !m.content.includes('```'))
            .slice(-20)
            .map((m) => ({
              role: (m.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
              content: m.content,
            }))
        : [];
    const recentSnapshot =
      recentFromMessages.length >= bgLiveHistoryRuntimeRef.current.length
        ? recentFromMessages
        : bgLiveHistoryRuntimeRef.current.slice(-20);

    client.connect(
      {
        apiKey: apiKeys.gemini_voice?.apiKey || undefined,
        voiceName: profile.voiceName || 'Charon',
        language,
        desktopAvailable: isDesktopElectron(),
        musicContext: {
          ...(currentMusicStateRef.current || {}),
          preferredPlatform: preferredMusicPlatform,
          activePlatform: activeMusicPlatformRef.current || undefined,
          recentTracks: recentTracksRef.current.slice(0, 20).map((r) => r.title),
        },
        history: recentSnapshot,
      },
      {
        onReady: () => {
          if (bgVoiceCancelledRef.current || bgLiveClientRef.current !== client) return;
          liveReady = true;
          if (bgLiveEndOfTurnSentRef.current && pcmPreRoll.length > 0) {
            for (const frame of pcmPreRoll) client.sendPcmBase64(frame);
            pcmPreRoll = [];
            client.sendEndOfTurn();
          }
        },
        onUnavailable: (reason) => {
          if (bgVoiceCancelledRef.current || bgLiveClientRef.current !== client) return;
          fallbackToTurnMode(reason);
        },
        onAudio: (data, mimeType) => {
          if (bgVoiceCancelledRef.current || bgLiveClientRef.current !== client) return;
          if (bgLiveGuardTimerRef.current !== null) {
            window.clearTimeout(bgLiveGuardTimerRef.current);
            bgLiveGuardTimerRef.current = null;
          }
          engageBgHardwareMicMute();
          setBgVoiceStatus('speaking');
          setBgVoiceNote(t.fpSpeaking);
          player.enqueuePcmBase64(data, mimeType);
        },
        onInputTranscript: (txt) => {
          if (bgVoiceCancelledRef.current) return;
          bgLiveUserAccRef.current = `${bgLiveUserAccRef.current} ${txt}`.replace(/\s+/g, ' ').trim();
        },
        onOutputTranscript: (txt) => {
          if (bgVoiceCancelledRef.current) return;
          engageBgHardwareMicMute();
          bgLiveAiAccRef.current = `${bgLiveAiAccRef.current} ${txt}`.replace(/\s+/g, ' ').trim();
        },
        onToolCall: (calls) => {
          if (bgVoiceCancelledRef.current || bgLiveClientRef.current !== client) return;
          engageBgHardwareMicMute();
          bgLiveTurnDoneRef.current = false;
          bgLiveToolPendingRef.current += 1;
          if (!bgLivePlayingRef.current) {
            setBgVoiceStatus('thinking');
            setBgVoiceNote('Fazendo · Mic mutado');
          }
          void Promise.all(
            calls.map(async (call) => {
              try {
                const rawRes = await handleExecuteLiveToolCall(call);
                const resCopy = { ...rawRes };
                const capturedB64 =
                  typeof resCopy.imageBase64 === 'string' ? resCopy.imageBase64 : '';
                if (
                  capturedB64 &&
                  !bgVoiceCancelledRef.current &&
                  bgLiveClientRef.current === client &&
                  client.isReady()
                ) {
                  client.sendVideoFrame(capturedB64, 'image/jpeg');
                }
                delete resCopy.imageBase64;
                return { id: call.id, name: call.name, response: resCopy };
              } catch (err) {
                return {
                  id: call.id,
                  name: call.name,
                  response: { ok: false, error: err instanceof Error ? err.message : 'Erro ao executar ação.' },
                };
              }
            })
          )
            .then((responses) => {
              bgLiveTurnDoneRef.current = false;
              if (!bgVoiceCancelledRef.current && bgLiveClientRef.current === client && client.isReady()) {
                client.sendToolResult(responses);
                if (bgLiveGuardTimerRef.current !== null) window.clearTimeout(bgLiveGuardTimerRef.current);
                bgLiveGuardTimerRef.current = window.setTimeout(() => {
                  if (
                    !bgVoiceCancelledRef.current &&
                    bgLiveClientRef.current === client &&
                    !bgLivePlayingRef.current &&
                    bgLiveToolPendingRef.current === 0
                  ) {
                    const uText = bgLiveUserAccRef.current.trim();
                    const aText = bgLiveAiAccRef.current.trim() || 'Pronto, já foi feito, senhor.';
                    stopBackgroundLiveSession();
                    if (uText || aText) void handleLiveTurnComplete(uText, aText);
                    void enqueueBgSpeech('Pronto, já foi feito, senhor.');
                  }
                }, 8500);
              }
            })
            .finally(() => {
              bgLiveToolPendingRef.current = Math.max(0, bgLiveToolPendingRef.current - 1);
            });
        },
        onTurnComplete: () => {
          if (bgVoiceCancelledRef.current || bgLiveClientRef.current !== client) return;
          bgLiveTurnDoneRef.current = true;
          if (!bgLivePlayingRef.current && !player.hasActiveAudio() && bgLiveToolPendingRef.current === 0) {
            window.setTimeout(() => {
              if (
                bgVoiceCancelledRef.current ||
                bgLiveClientRef.current !== client ||
                bgLivePlayingRef.current ||
                player.hasActiveAudio() ||
                bgLiveToolPendingRef.current > 0
              ) {
                return;
              }
              completeLiveTurn();
            }, 180);
          }
        },
        onDisconnected: (reason) => {
          if (bgVoiceCancelledRef.current || bgLiveClientRef.current !== client) return;
          const uText = bgLiveUserAccRef.current.trim();
          const aText = bgLiveAiAccRef.current.trim();
          if (!aText && !bgLivePlayingRef.current) {
            fallbackToTurnMode(reason);
          } else {
            if (uText || aText) {
              if (uText) bgLiveHistoryRuntimeRef.current.push({ role: 'user', content: uText });
              if (aText) bgLiveHistoryRuntimeRef.current.push({ role: 'assistant', content: aText });
              void handleLiveTurnComplete(uText, aText);
            }
            stopBackgroundLiveSession();
            syncBgCompletionState();
          }
        },
      }
    );

    // Speech-Band AudioContext + 16kHz PCM capture + 25fps AI playback level pump
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      bgLiveAudioCtxRef.current = ctx;
      ctx.resume().catch(() => {});
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.55;
      source.connect(analyser);

      const processor = ctx.createScriptProcessor(2048, 1, 1);
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;
      source.connect(processor);
      processor.connect(silentGain);
      silentGain.connect(ctx.destination);
      bgLiveProcRef.current = processor;

      processor.onaudioprocess = (ev) => {
        if (bgVoiceCancelledRef.current || bgMicMutedRef.current || bgLiveEndOfTurnSentRef.current) return;
        const pcmB64 = resampleTo16kPcmBase64(ev.inputBuffer.getChannelData(0), ctx.sampleRate);
        if (!pcmB64) return;
        pcmPreRoll.push(pcmB64);
        if (pcmPreRoll.length > (liveReady ? 5 : 40)) {
          pcmPreRoll.shift();
        }
        if (speechGateOpen && client.isReady()) {
          client.sendPcmBase64(pcmB64);
        }
      };

      const freqData = new Uint8Array(analyser.frequencyBinCount);
      let lastLevelPushTs = 0;

      const sendLiveEndNow = () => {
        if (bgLiveEndOfTurnSentRef.current || bgVoiceCancelledRef.current) return;
        bgLiveEndOfTurnSentRef.current = true;
        speechDetected = false;
        speechGateOpen = false;
        engageBgHardwareMicMute();
        setBgVoiceStatus('thinking');
        setBgVoiceNote('Mic mutado');
        setBgVoiceLevel(0.28);
        if (client.isReady()) {
          for (const frame of pcmPreRoll) client.sendPcmBase64(frame);
          pcmPreRoll = [];
          if (liveScreenRef.current && profile.activeModelHasVision) {
            void grabLiveScreenFrame().then((snap) => {
              if (
                snap.ok &&
                snap.base64 &&
                !bgVoiceCancelledRef.current &&
                bgLiveClientRef.current === client &&
                client.isReady()
              ) {
                client.sendVideoFrame(snap.base64, 'image/jpeg');
              }
              if (!bgVoiceCancelledRef.current && bgLiveClientRef.current === client && client.isReady()) {
                client.sendEndOfTurn();
              }
            });
          } else {
            client.sendEndOfTurn();
          }
        }
        if (bgLiveGuardTimerRef.current !== null) window.clearTimeout(bgLiveGuardTimerRef.current);
        bgLiveGuardTimerRef.current = window.setTimeout(() => {
          if (
            !bgVoiceCancelledRef.current &&
            bgLiveClientRef.current === client &&
            !bgLivePlayingRef.current &&
            bgLiveToolPendingRef.current === 0 &&
            !bgLiveAiAccRef.current
          ) {
            if (liveReady && !bgLiveUserAccRef.current.trim()) {
              // No speech heard on empty manual click — simply unlock mic back to listening
              bgLiveStreamRef.current?.getAudioTracks().forEach((tr) => {
                if (!tr.enabled) tr.enabled = true;
              });
              resetTurnVad();
              bgMicMutedRef.current = false;
              setBgMicMuted(false);
              setBgVoiceStatus('listening');
              setBgVoiceNote(t.fpListening);
              setBgVoiceLevel(0.18);
              return;
            }
            fallbackToTurnMode('Tempo limite Live — alternando para resposta rápida');
          }
        }, 9000);
      };

      (client as unknown as { __finishBgTurn?: () => void }).__finishBgTurn = sendLiveEndNow;

      bgLiveLevelTimerRef.current = window.setInterval(() => {
        if (bgVoiceCancelledRef.current) return;
        if (bgLivePlayingRef.current && bgLivePlayerRef.current) {
          setBgVoiceLevel(bgLivePlayerRef.current.getAudioLevel());
        }
      }, 42);

      const vadLoop = () => {
        if (bgVoiceCancelledRef.current || bgLiveClientRef.current !== client) return;
        const now = performance.now();
        if (!bgMicMutedRef.current && !bgLiveEndOfTurnSentRef.current) {
          analyser.getByteFrequencyData(freqData);
          const energy = computeSpeechBandEnergy(freqData, ctx.sampleRate, analyser.fftSize);
          if (now - lastLevelPushTs >= 40) {
            lastLevelPushTs = now;
            setBgVoiceLevel(energy);
          }
          if (!speechDetected) {
            noiseFloor = Math.max(0.014, Math.min(0.11, noiseFloor * 0.95 + energy * 0.05));
          }
          const startThresh = Math.max(0.068, noiseFloor * 2.35);
          const keepThresh = Math.max(0.048, noiseFloor * 1.85);
          const thresh = speechDetected ? keepThresh : startThresh;

          if (energy > thresh) {
            if (!speechDetected) {
              if (onsetStartMs === 0) onsetStartMs = now;
              else if (now - onsetStartMs >= 105) {
                speechDetected = true;
                speechGateOpen = true;
                lastVoiceMs = now;
                if (client.isReady() && pcmPreRoll.length > 0) {
                  for (const frame of pcmPreRoll) client.sendPcmBase64(frame);
                  pcmPreRoll = [];
                }
              }
            } else {
              lastVoiceMs = now;
            }
          } else {
            onsetStartMs = 0;
            if (speechDetected && now - lastVoiceMs >= 650) {
              sendLiveEndNow();
            }
          }
        }
        bgLiveRafRef.current = requestAnimationFrame(vadLoop);
      };
      bgLiveRafRef.current = requestAnimationFrame(vadLoop);
    } catch {
      fallbackToTurnMode();
    }
  }, [
    apiKeys.gemini_voice?.apiKey,
    engageBgHardwareMicMute,
    enqueueBgSpeech,
    handleExecuteLiveToolCall,
    handleLiveTurnComplete,
    language,
    preferredMusicPlatform,
    profile.voiceName,
    startBackgroundRecordingSession,
    stopBackgroundLiveSession,
    syncBgCompletionState,
    t.fpListening,
    t.fpSpeaking,
  ]);

  resumeBgMicListeningRef.current = () => {
    const canTryLive =
      activeTabRef.current === 'chat' &&
      profile.activeProvider === 'free_gemini' &&
      (!isDesktopElectron() || Boolean(apiKeys.gemini_voice?.apiKey || desktopAiStudioStatus.hasKey));
    if (canTryLive) {
      void startBackgroundLiveSession();
    } else {
      void startBackgroundRecordingSession({ autoSendOnSilence: true });
    }
  };

  const handleToggleBackgroundVoice = useCallback(async () => {
    unlockAudioOutput();
    const cur = bgVoiceStatusRef.current;

    // While AI is thinking, speaking, or running a background action: keep mic strictly muted!
    if (
      bgMicMutedRef.current ||
      cur === 'thinking' ||
      cur === 'speaking' ||
      bgActionBusyCountRef.current > 0
    ) {
      return;
    }

    if (cur === 'reconnecting') {
      handleCancelBackgroundVoice();
      return;
    }

    // Second click / Ctrl+Alt+V while listening: immediately send & mute mic (keeps mic open for next turn after AI replies!)
    if (cur === 'listening') {
      if (bgLiveClientRef.current) {
        const clientWithFinish = bgLiveClientRef.current as unknown as { __finishBgTurn?: () => void };
        if (typeof clientWithFinish.__finishBgTurn === 'function') {
          clientWithFinish.__finishBgTurn();
          return;
        }
      }
      if (bgRecRef.current) {
        cleanupBgVad();
        engageBgHardwareMicMute();
        const session = bgRecRef.current;
        bgRecRef.current = null;
        bgVoiceCancelledRef.current = false;
        setBgVoiceStatus('thinking');
        setBgVoiceNote('Mic mutado');
        setBgVoiceLevel(0.28);
        const recorded = await session.stop();
        if (bgVoiceCancelledRef.current) return;
        if (!recorded) {
          syncBgCompletionState();
          return;
        }
        await submitRecordedBackgroundAudio(recorded);
        return;
      }
      if (bgSpeechRecRef.current) {
        const rec = bgSpeechRecRef.current;
        try {
          rec.stop();
        } catch {
          // ignore
        }
        return;
      }
    }

    // Start background voice session & keep mic open between turns until user presses X
    bgKeepMicOpenRef.current = true;
    const canTryLive =
      activeTabRef.current === 'chat' &&
      profile.activeProvider === 'free_gemini' &&
      (!isDesktopElectron() || Boolean(apiKeys.gemini_voice?.apiKey || desktopAiStudioStatus.hasKey));

    if (canTryLive) {
      await startBackgroundLiveSession();
    } else {
      await startBackgroundRecordingSession({ autoSendOnSilence: true });
    }
  }, [
    apiKeys.gemini_voice?.apiKey,
    cleanupBgVad,
    desktopAiStudioStatus.hasKey,
    engageBgHardwareMicMute,
    handleCancelBackgroundVoice,
    profile.activeProvider,
    startBackgroundLiveSession,
    startBackgroundRecordingSession,
    submitRecordedBackgroundAudio,
    syncBgCompletionState,
  ]);

  // Network reconnect watcher for background voice commands
  useEffect(() => {
    const handleOnline = () => {
      if (pendingBgRetryAudioRef.current) {
        const queued = pendingBgRetryAudioRef.current;
        pendingBgRetryAudioRef.current = null;
        setBgVoiceWarning('Conexão restaurada');
        window.setTimeout(() => {
          setBgVoiceWarning((prev) => (prev === 'Conexão restaurada' ? '' : prev));
        }, 2500);
        void submitRecordedBackgroundAudio(queued);
      } else if (bgVoiceReconnecting) {
        setBgVoiceReconnecting(false);
        syncBgCompletionState();
        setBgVoiceWarning('Conexão restaurada');
        window.setTimeout(() => {
          setBgVoiceWarning((prev) => (prev === 'Conexão restaurada' ? '' : prev));
        }, 2500);
      }
    };
    const handleOffline = () => {
      if (bgVoiceStatusRef.current !== 'idle' || profile.continuousListening) {
        setBgVoiceReconnecting(true);
        setBgVoiceWarning('Sem conexão — reconectando...');
      }
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [bgVoiceReconnecting, profile.continuousListening, submitRecordedBackgroundAudio, syncBgCompletionState]);

  // Optional "Escuta contínua" ("Vortex" wake word) — OFF by default
  useEffect(() => {
    if (!user || !profile.continuousListening) {
      if (wakeSessionRef.current) {
        wakeSessionRef.current.stop();
        wakeSessionRef.current = null;
      }
      setBgWakeMicActive(false);
      return;
    }

    let cancelled = false;
    let reconnectTimer: number | null = null;

    const bootWake = async () => {
      if (cancelled) return;
      const session = await startContinuousWakeListener({
        groqApiKey: apiKeys.groq?.apiKey || '',
        geminiApiKey: apiKeys.gemini_voice?.apiKey || '',
        preferredProvider: profile.activeProvider === 'groq' ? 'groq' : 'gemini',
        onStatusLevel: (lvl) => {
          if (!cancelled && bgVoiceStatusRef.current === 'idle' && !bgMicMutedRef.current) {
            setBgVoiceLevel(lvl * 0.6);
          }
        },
        onWakeWord: (command) => {
          if (cancelled || sendingRef.current || bgMicMutedRef.current || bgActionBusyCountRef.current > 0) return;
          if (command.trim()) {
            engageBgHardwareMicMute();
            void sendMessageCoreRef.current?.(command.trim(), { backgroundVoice: true }).finally(() => {
              if (!bgVoiceCancelledRef.current) syncBgCompletionState();
            });
          } else {
            const canTryLive =
              activeTabRef.current === 'chat' &&
              profile.activeProvider === 'free_gemini' &&
              (!isDesktopElectron() || Boolean(apiKeys.gemini_voice?.apiKey || desktopAiStudioStatus.hasKey));
            if (canTryLive) {
              void startBackgroundLiveSession();
            } else {
              void startBackgroundRecordingSession({ autoSendOnSilence: true });
            }
          }
        },
        onDrop: (kind, reason) => {
          if (cancelled) return;
          wakeSessionRef.current = null;
          setBgWakeMicActive(false);
          setBgVoiceReconnecting(true);
          setBgVoiceWarning(reason);
          const delay = Math.min(10000, 1800 * Math.pow(1.6, bgReconnectAttemptsRef.current));
          bgReconnectAttemptsRef.current = Math.min(4, bgReconnectAttemptsRef.current + 1);
          if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
          reconnectTimer = window.setTimeout(() => {
            if (cancelled) return;
            if (kind === 'network' && !navigator.onLine) {
              void bootWake();
              return;
            }
            void bootWake();
          }, delay);
        },
      });

      if (cancelled) {
        session?.stop();
        return;
      }
      if (session) {
        wakeSessionRef.current = session;
        bgReconnectAttemptsRef.current = 0;
        setBgWakeMicActive(true);
        setBgVoiceReconnecting(false);
        setBgVoiceWarning('');
      }
    };

    void bootWake();

    return () => {
      cancelled = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (wakeSessionRef.current) {
        wakeSessionRef.current.stop();
        wakeSessionRef.current = null;
      }
      setBgWakeMicActive(false);
    };
  }, [
    apiKeys.gemini_voice?.apiKey,
    apiKeys.groq?.apiKey,
    desktopAiStudioStatus.hasKey,
    engageBgHardwareMicMute,
    profile.activeProvider,
    profile.continuousListening,
    startBackgroundLiveSession,
    startBackgroundRecordingSession,
    syncBgCompletionState,
    user,
  ]);

  // Pause passive wake-word capture automatically while AI speaks, background voice session/actions run, or Call Modal is open
  useEffect(() => {
    const shouldPause =
      voiceCallOpen ||
      isAiSpeaking ||
      bgMicMuted ||
      bgActionBusy ||
      bgVoiceStatus === 'listening' ||
      bgVoiceStatus === 'thinking' ||
      bgVoiceStatus === 'speaking';
    wakeSessionRef.current?.setPaused(shouldPause);
  }, [bgActionBusy, bgMicMuted, bgVoiceStatus, isAiSpeaking, voiceCallOpen]);

  // Web fallback global shortcut Ctrl+Alt+V (Desktop uses globalShortcut in electron/main.cjs)
  useEffect(() => {
    if (!user || isDesktopElectron()) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.altKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        void handleToggleBackgroundVoice();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleToggleBackgroundVoice, user]);

  // Listen to native Electron floating bar & Ctrl+Alt+V global actions
  useEffect(() => {
    const desktop = window.vortexDesktop;
    if (!desktop?.onQuickAction || !user) return;
    return desktop.onQuickAction((action) => {
      if (action === 'mic') {
        void handleToggleBackgroundVoice();
      } else if (action === 'mic_cancel') {
        handleCancelBackgroundVoice();
      } else if (action === 'screenshot') {
        void handleToggleLiveScreen();
      } else if (action === 'close_floating') {
        void handleUpdateProfile({ floatingPanelEnabled: false });
      }
    });
  }, [handleCancelBackgroundVoice, handleToggleBackgroundVoice, handleToggleLiveScreen, handleUpdateProfile, user]);

  // Ensure background voice hardware streams stop cleanly on sign-out or unmount
  useEffect(() => {
    if (!user) {
      handleCancelBackgroundVoice();
    }
    return () => {
      handleCancelBackgroundVoice();
    };
  }, [handleCancelBackgroundVoice, user]);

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
      language: getSpeechLocale(language),
      onTranscript: (spoken) => {
        const prefix = dictBaseInputRef.current.trim();
        setInput(prefix ? `${prefix} ${spoken}` : spoken);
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

  const handleSwitchTab = (nextTab: WorkspaceMode) => {
    if (nextTab === activeTabRef.current) return;
    // Forget any in-flight work/streams/voice sessions from the tab being left
    cancelActiveWorkspaceSession();
    stopBackgroundVoiceForChatSwitch();
    lastTabConvIdRef.current[activeTabRef.current] = activeConvIdRef.current;

    activeTabRef.current = nextTab;
    setActiveTab(nextTab);
    if (nextTab !== 'dev' && devReadOnlySessionRef.current) {
      devReadOnlySessionRef.current = false;
      setDevReadOnlySession(false);
      void window.vortexDesktop?.devSetReadOnlySession?.(false);
    }
    setPlusMenuOpen(false);
    setOpenConvMenuId(null);
    setSidebarOpen(false);

    const savedId = lastTabConvIdRef.current[nextTab];
    const matchingSaved = savedId
      ? conversations.find((c) => c.id === savedId && (c.mode === 'dev' ? 'dev' : 'chat') === nextTab)
      : undefined;
    const targetConv =
      matchingSaved ||
      conversations.find((c) => (c.mode === 'dev' ? 'dev' : 'chat') === nextTab) ||
      null;

    // Immediately wipe visible messages & old Dev UI so nothing leaks across tabs
    messagesRef.current = [];
    setMessages([]);
    activeConvIdRef.current = targetConv?.id || null;
    setActiveConvId(targetConv?.id || null);

    if (nextTab === 'dev') {
      void syncDevProjectForConversation(targetConv);
    } else {
      resetDevWorkspaceUi();
    }
    triggerFloatingPanelRefocus();
  };

  const handleSelectConversation = (conv: Conversation) => {
    const convMode: WorkspaceMode = conv.mode === 'dev' ? 'dev' : 'chat';
    if (
      conv.id === activeConvIdRef.current &&
      convMode === activeTabRef.current
    ) {
      setSidebarOpen(false);
      setOpenConvMenuId(null);
      return;
    }

    cancelActiveWorkspaceSession();
    stopBackgroundVoiceForChatSwitch();
    activeTabRef.current = convMode;
    setActiveTab(convMode);
    setPlusMenuOpen(false);
    setOpenConvMenuId(null);
    setSidebarOpen(false);

    messagesRef.current = [];
    setMessages([]);
    activeConvIdRef.current = conv.id;
    setActiveConvId(conv.id);
    lastTabConvIdRef.current[convMode] = conv.id;

    if (convMode === 'dev') {
      void syncDevProjectForConversation(conv);
    } else {
      resetDevWorkspaceUi();
    }
    triggerFloatingPanelRefocus();
  };

  const handleNewChat = () => {
    cancelActiveWorkspaceSession();
    stopBackgroundVoiceForChatSwitch();
    setPlusMenuOpen(false);
    setOpenConvMenuId(null);
    setSidebarOpen(false);
    activeTabRef.current = 'chat';
    setActiveTab('chat');
    activeConvIdRef.current = null;
    setActiveConvId(null);
    lastTabConvIdRef.current.chat = null;
    messagesRef.current = [];
    setMessages([]);
    resetDevWorkspaceUi();
    if (!restoreFloatingPanelAfterEmptyIfNeeded()) {
      triggerFloatingPanelRefocus();
    }
  };

  const handleCreateProject = async () => {
    cancelActiveWorkspaceSession();
    stopBackgroundVoiceForChatSwitch();
    const sessionAtStart = workspaceSessionRef.current;
    if (activeTabRef.current !== 'dev') {
      lastTabConvIdRef.current[activeTabRef.current] = activeConvIdRef.current;
    }
    setPlusMenuOpen(false);
    setOpenConvMenuId(null);
    setSidebarOpen(false);
    activeTabRef.current = 'dev';
    setActiveTab('dev');
    resetDevWorkspaceUi();
    messagesRef.current = [];
    setMessages([]);
    activeConvIdRef.current = null;
    setActiveConvId(null);

    const desktop = window.vortexDesktop;
    if (desktop?.isDesktop && desktop.devSelectProjectFolder) {
      const res = await desktop.devSelectProjectFolder();
      if (sessionAtStart !== workspaceSessionRef.current) return;
      if (res.cancelled) return;
      if (!res.ok || !res.path) {
        showToast(res.error || 'Não foi possível abrir a pasta do projeto.', 'error');
        return;
      }

      const nextProj: DevProjectInfo = {
        name: res.name || 'projeto',
        path: res.path,
        isDesktopFolder: true,
        files: res.files || [],
      };
      setDevProject(nextProj);
      devProjectRef.current = nextProj;

      if (user) {
        const created = await createConversation(
          user.uid,
          nextProj.name,
          profile.activeProvider,
          profile.activeModel,
          { mode: 'dev', projectName: nextProj.name, projectPath: nextProj.path }
        );
        if (sessionAtStart !== workspaceSessionRef.current) return;
        devProjectsByConvRef.current[created.id] = nextProj;
        skipNextLoadConvIdRef.current = created.id;
        lastTabConvIdRef.current.dev = created.id;
        activeConvIdRef.current = created.id;
        setConversations((prev) =>
          [created, ...prev].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
        );
        setActiveConvId(created.id);
        messagesRef.current = [];
        setMessages([]);
        if (!restoreFloatingPanelAfterEmptyIfNeeded()) {
          triggerFloatingPanelRefocus();
        }
      }
      showToast(`Projeto aberto: ${nextProj.name}`);
      return;
    }

    setCreateProjectModalOpen(true);
  };

  const handleCreateWebProject = async (
    projectName: string,
    templateId: DevTemplateId = 'blank'
  ) => {
    cancelActiveWorkspaceSession();
    stopBackgroundVoiceForChatSwitch();
    const sessionAtStart = workspaceSessionRef.current;
    setCreateProjectModalOpen(false);
    setPlusMenuOpen(false);
    setOpenConvMenuId(null);
    setSidebarOpen(false);
    resetDevWorkspaceUi();

    const templateFiles = getDevTemplateFiles(templateId, projectName);
    webVirtualFilesRef.current = { ...templateFiles };
    const virtualEntries: DevProjectFileEntry[] = Object.keys(templateFiles)
      .sort((a, b) => a.localeCompare(b))
      .map((p) => ({
        path: p,
        size: new Blob([templateFiles[p]]).size,
        isDirectory: false,
      }));

    const nextProj: DevProjectInfo = {
      name: projectName,
      path: `virtual://${projectName}`,
      isDesktopFolder: false,
      files: virtualEntries,
    };
    setDevProject(nextProj);
    devProjectRef.current = nextProj;
    activeTabRef.current = 'dev';
    setActiveTab('dev');
    messagesRef.current = [];
    setMessages([]);
    activeConvIdRef.current = null;
    setActiveConvId(null);

    if (user) {
      const created = await createConversation(
        user.uid,
        projectName,
        profile.activeProvider,
        profile.activeModel,
        { mode: 'dev', projectName, projectPath: nextProj.path }
      );
      if (sessionAtStart !== workspaceSessionRef.current) return;
      devProjectsByConvRef.current[created.id] = nextProj;
      skipNextLoadConvIdRef.current = created.id;
      lastTabConvIdRef.current.dev = created.id;
      activeConvIdRef.current = created.id;
      setConversations((prev) =>
        [created, ...prev].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
      );
      setActiveConvId(created.id);
      messagesRef.current = [];
      setMessages([]);
      if (!restoreFloatingPanelAfterEmptyIfNeeded()) {
        triggerFloatingPanelRefocus();
      }
    }
    showToast(
      virtualEntries.length > 0
        ? `Projeto criado com base pronta (${virtualEntries.length} arquivos): ${projectName}`
        : `Projeto criado: ${projectName}`
    );
  };

  const handleUndoDevChanges = async () => {
    const convId = activeConvIdRef.current;
    const proj = devProjectRef.current;
    if (!convId || !proj) return;
    const stack = devUndoStackByConvRef.current[convId] || [];
    if (stack.length === 0) return;

    const lastBatch = stack[stack.length - 1];
    const remaining = stack.slice(0, -1);

    try {
      if (proj.isDesktopFolder && window.vortexDesktop?.devApplyProjectChanges) {
        const revertOps = lastBatch.map((ch) =>
          ch.action === 'create'
            ? { path: ch.path, action: 'delete' as const, content: '' }
            : { path: ch.path, action: 'edit' as const, content: ch.beforeContent }
        );
        const res = await window.vortexDesktop.devApplyProjectChanges(proj.path, revertOps);
        if (!res.ok) {
          showToast(res.error || 'Não foi possível desfazer a alteração.', 'error');
          return;
        }
        if (window.vortexDesktop.devListProjectFiles) {
          const listed = await window.vortexDesktop.devListProjectFiles(proj.path);
          if (listed.ok) {
            setDevProject((prev) => {
              const updated = prev ? { ...prev, files: listed.files } : prev;
              if (updated) {
                devProjectRef.current = updated;
                devProjectsByConvRef.current[convId] = updated;
              }
              return updated;
            });
          }
        }
      } else {
        const nextVirtual = { ...webVirtualFilesRef.current };
        for (const ch of lastBatch) {
          if (ch.action === 'create') {
            delete nextVirtual[ch.path];
          } else {
            nextVirtual[ch.path] = ch.beforeContent;
          }
        }
        webVirtualFilesRef.current = nextVirtual;
        const entries: DevProjectFileEntry[] = Object.keys(nextVirtual)
          .sort((a, b) => a.localeCompare(b))
          .map((p) => ({
            path: p,
            size: new Blob([nextVirtual[p]]).size,
            isDirectory: false,
          }));
        setDevProject((prev) => {
          const updated = prev ? { ...prev, files: entries } : prev;
          if (updated) {
            devProjectRef.current = updated;
            devProjectsByConvRef.current[convId] = updated;
          }
          return updated;
        });
      }

      devUndoStackByConvRef.current[convId] = remaining;
      setDevUndoCount(remaining.length);
      setDevLatestChanges({});
      showToast(t.devUndoSuccess);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao desfazer alteração.', 'error');
    }
  };

  const handleRefreshDevFiles = async () => {
    const proj = devProjectRef.current;
    if (!proj) return;
    if (proj.isDesktopFolder && window.vortexDesktop?.devListProjectFiles) {
      const res = await window.vortexDesktop.devListProjectFiles(proj.path);
      if (res.ok) {
        setDevProject((prev) => (prev ? { ...prev, files: res.files } : prev));
      } else if (res.error) {
        showToast(res.error, 'error');
      }
    } else {
      const entries: DevProjectFileEntry[] = Object.keys(webVirtualFilesRef.current)
        .sort((a, b) => a.localeCompare(b))
        .map((p) => ({
          path: p,
          size: new Blob([webVirtualFilesRef.current[p]]).size,
          isDirectory: false,
        }));
      setDevProject((prev) => (prev ? { ...prev, files: entries } : prev));
    }
  };

  const handleSelectDevFile = async (relPath: string) => {
    const proj = devProjectRef.current;
    if (!proj) return;
    setDevSelectedPath(relPath);
    const ch = devLatestChanges[relPath];
    setDevViewMode(ch ? 'diff' : 'code');
    if (ch && ch.action === 'delete') {
      setDevSelectedContent(ch.beforeContent);
      return;
    }
    if (proj.isDesktopFolder && window.vortexDesktop?.devReadProjectFile) {
      setDevSelectedLoading(true);
      try {
        const res = await window.vortexDesktop.devReadProjectFile(proj.path, relPath);
        if (res.ok && typeof res.content === 'string') {
          setDevSelectedContent(res.content);
        } else {
          showToast(res.error || 'Erro ao abrir arquivo.', 'error');
        }
      } finally {
        setDevSelectedLoading(false);
      }
    } else {
      setDevSelectedContent(webVirtualFilesRef.current[relPath] || '');
    }
  };

  const handleDownloadDevZip = async () => {
    const proj = devProjectRef.current;
    if (!proj) return;
    setDevZipLoading(true);
    try {
      if (proj.isDesktopFolder && window.vortexDesktop?.devDownloadProjectZip) {
        const res = await window.vortexDesktop.devDownloadProjectZip(proj.path, proj.name);
        if (res.cancelled) return;
        if (res.ok) {
          showToast(`ZIP salvo (${res.fileCount || 0} arquivos).`);
        } else {
          showToast(res.error || 'Erro ao gerar ZIP.', 'error');
        }
      } else {
        const res = await downloadVirtualProjectZip(proj.name, webVirtualFilesRef.current);
        if (res.ok) {
          showToast(`ZIP baixado (${res.fileCount} arquivos).`);
        } else {
          showToast('Nenhum arquivo no projeto para baixar.', 'error');
        }
      }
    } finally {
      setDevZipLoading(false);
    }
  };

  useEffect(() => {
    const desktop = window.vortexDesktop;
    if (!desktop?.isDesktop || !desktop.devGetPreviewServerStatus) return;
    void desktop.devGetPreviewServerStatus().then((st) => {
      if (st) setDevPreviewServerStatus(st);
    });
  }, []);

  const handleOpenDevPreview = async (confirmUnknownPackages = false, targetMessageId?: string) => {
    const proj = devProjectRef.current;
    if (!proj) return;
    setDevPreviewOpen(true);
    setDevPreviewCompiling(true);
    setDevPreviewError('');
    setDevPreviewMissingNode(false);
    setDevPreviewUnknownPackages([]);
    try {
      let res: DevCompileResult;
      if (proj.isDesktopFolder && window.vortexDesktop?.devCompileProject) {
        res = await window.vortexDesktop.devCompileProject(proj.path, { confirmUnknownPackages });
      } else {
        const bundled = buildIsolatedPreviewBundle(webVirtualFilesRef.current);
        res = { ...bundled, mode: 'virtual' };
      }
      if (res.ok && res.html) {
        setDevPreviewHtml(res.html);
        setDevPreviewError('');
        setDevPreviewDesktopShot(res.desktopScreenshot || '');
        setDevPreviewMobileShot(res.mobileScreenshot || '');
        if (targetMessageId) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === targetMessageId && m.devProjectCard
                ? {
                    ...m,
                    devProjectCard: {
                      ...m.devProjectCard,
                      compiledOk: true,
                      compileError: undefined,
                      missingNode: false,
                      needsPackageConfirmation: false,
                      unknownPackages: [],
                      desktopScreenshot: res.desktopScreenshot || m.devProjectCard.desktopScreenshot,
                      mobileScreenshot: res.mobileScreenshot || m.devProjectCard.mobileScreenshot,
                    },
                  }
                : m
            )
          );
        }
      } else {
        setDevPreviewHtml(res.html || '');
        const errMsg =
          res.errorSummaryPt || res.errors[0] || 'Não foi possível compilar o site.';
        setDevPreviewError(errMsg);
        setDevPreviewMissingNode(Boolean(res.missingNode));
        setDevPreviewUnknownPackages(res.unknownPackages || []);
        if (targetMessageId) {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === targetMessageId && m.devProjectCard
                ? {
                    ...m,
                    devProjectCard: {
                      ...m.devProjectCard,
                      compiledOk: false,
                      compileError: errMsg,
                      missingNode: Boolean(res.missingNode),
                      needsPackageConfirmation: Boolean(res.needsPackageConfirmation),
                      unknownPackages: res.unknownPackages || [],
                    },
                  }
                : m
            )
          );
        }
      }
    } catch (err) {
      setDevPreviewError(
        err instanceof Error ? err.message : 'Erro inesperado ao compilar o site.'
      );
    } finally {
      setDevPreviewCompiling(false);
    }
  };

  const handleStartDevPreviewServer = async () => {
    const proj = devProjectRef.current;
    const desktop = window.vortexDesktop;
    if (!proj || !proj.isDesktopFolder || !desktop?.devStartPreviewServer) return;
    setDevPreviewServerLoading(true);
    try {
      const res = await desktop.devStartPreviewServer(proj.path);
      if (res.ok && res.url) {
        setDevPreviewServerStatus({
          running: true,
          url: res.url,
          port: res.port || 0,
          projectRoot: proj.path,
          mode: res.mode,
        });
        showToast(t.devServerActive(res.url));
      } else {
        showToast(res.error || 'Erro ao iniciar servidor local.', 'error');
      }
    } finally {
      setDevPreviewServerLoading(false);
    }
  };

  const handleStopDevPreviewServer = async () => {
    const desktop = window.vortexDesktop;
    if (!desktop?.devStopPreviewServer) return;
    setDevPreviewServerLoading(true);
    try {
      await desktop.devStopPreviewServer();
      setDevPreviewServerStatus({ running: false, url: '', port: 0, projectRoot: '' });
      showToast(t.devStopServer);
    } finally {
      setDevPreviewServerLoading(false);
    }
  };

  const handleOfferInstallNode = async (messageId?: string) => {
    setDevMissingRuntime(null);
    setDevPreviewOpen(false);
    const desktop = window.vortexDesktop;
    if (!desktop?.isDesktop) {
      handleOpenRuntimeDownload('https://nodejs.org/');
      return;
    }
    const installAction: VortexAction = {
      type: 'run_command',
      title: 'Instalar Node.js (LTS) oficial via winget',
      description: 'Necessário para rodar npm install e vite build ao compilar sites no Vortex Code Dev.',
      reason: 'O Node.js não foi encontrado neste PC. Ele é necessário para instalar pacotes e compilar o projeto web.',
      source: 'winget (repositório oficial Microsoft — OpenJS.NodeJS.LTS)',
      cwd: devProjectRef.current?.path || undefined,
      payload: 'winget install --id OpenJS.NodeJS.LTS -e --accept-package-agreements --accept-source-agreements',
      installTarget: 'Node.js LTS',
      attempt: 1,
      maxAttempts: 3,
    };
    const prep = desktop.prepareAction
      ? await desktop.prepareAction({ action: installAction })
      : { ok: true, confirmationId: undefined, cwd: undefined, safety: undefined };
    const convId = activeConvIdRef.current || activeConvId || '';
    setPendingPermission({
      action: {
        ...installAction,
        ...(prep.cwd ? { cwd: prep.cwd } : {}),
        ...(prep.safety ? { safety: prep.safety } : {}),
      },
      convId,
      messageId: messageId || 'local-node-install',
      confirmationId: prep.confirmationId,
    });
  };

  const handleFixPreviewError = (errorMessage: string) => {
    setDevPreviewOpen(false);
    devAutoFixAttemptRef.current = 0;
    setActiveTab('dev');
    activeTabRef.current = 'dev';
    const prompt = `Corrija o seguinte erro encontrado ao compilar/visualizar o site e reenvie apenas os arquivos completos corrigidos:\n\n${errorMessage}`;
    void sendMessageCoreRef.current?.(prompt);
  };

  useEffect(() => {
    devRefreshFilesRef.current = handleRefreshDevFiles;
  });

  useEffect(() => {
    sendMessageCoreRef.current = async (
      text: string,
      opts?: { voiceMode?: boolean; backgroundVoice?: boolean }
    ) => {
      await sendMessageCore(text, opts);
    };
  });

  const triggerAiErrorFix = useCallback(
    (info: {
      runtime: DevRuntimeKind | null;
      commandDisplay: string;
      entryFile: string;
      exitCode: number | null;
      output: string;
    }) => {
      if (!user || sendingRef.current || !sendMessageCoreRef.current) return;
      const tail = info.output.trim().slice(-2500);
      const rtName = info.runtime === 'python' ? 'Python' : 'Node.js';
      const filePart = info.entryFile ? `\nArquivo: ${info.entryFile}` : '';
      const prompt = `${t.devAutoFixPromptIntro}\n\nAmbiente: ${rtName}${filePart}\nComando: ${info.commandDisplay}\nCódigo de saída: ${info.exitCode ?? 'erro'}\n\nSaída:\n\`\`\`\n${tail || '(sem saída)'}\n\`\`\``;
      setActiveTab('dev');
      activeTabRef.current = 'dev';
      void sendMessageCoreRef.current(prompt);
    },
    [t.devAutoFixPromptIntro, user]
  );

  useEffect(() => {
    const desktop = window.vortexDesktop;
    if (!desktop?.isDesktop || !desktop.onDevRunEvent) return;
    const unsubscribe = desktop.onDevRunEvent((evt) => {
      if (evt.runId && devRunMetaRef.current.runId && evt.runId !== devRunMetaRef.current.runId) {
        return;
      }
      if (evt.type === 'stdout' || evt.type === 'stderr' || evt.type === 'status') {
        const chunk = evt.text || '';
        if (!chunk) return;
        devRunOutputRef.current = (devRunOutputRef.current + chunk).slice(-200_000);
        const logType: 'stdout' | 'stderr' | 'meta' =
          evt.type === 'stderr' ? 'stderr' : evt.type === 'status' ? 'meta' : 'stdout';
        setDevRunState((prev) => ({
          ...prev,
          logs: [...prev.logs.slice(-600), { type: logType, text: chunk }],
        }));
      } else if (evt.type === 'exit') {
        const isStopped = Boolean(evt.stopped);
        const failed = !isStopped && (Boolean(evt.error) || (typeof evt.exitCode === 'number' && evt.exitCode !== 0));
        const meta = devRunMetaRef.current;
        if (evt.error) {
          devRunOutputRef.current += `\n${evt.error}\n`;
        }
        setDevRunState((prev) => ({
          ...prev,
          status: isStopped ? 'stopped' : failed ? 'error' : 'success',
          exitCode: typeof evt.exitCode === 'number' ? evt.exitCode : null,
          durationMs: typeof evt.durationMs === 'number' ? evt.durationMs : null,
          errorText: evt.error || '',
          logs: evt.error
            ? [...prev.logs, { type: 'stderr', text: `\n${evt.error}\n` }]
            : prev.logs,
        }));

        if (!isStopped && !failed && meta.mode === 'install') {
          void devRefreshFilesRef.current?.();
        }
        if (failed && !meta.autoFixSent) {
          meta.autoFixSent = true;
          triggerAiErrorFix({
            runtime: meta.runtime,
            commandDisplay: meta.commandDisplay,
            entryFile: meta.entryFile,
            exitCode: typeof evt.exitCode === 'number' ? evt.exitCode : null,
            output: devRunOutputRef.current,
          });
        }
      }
    });
    return unsubscribe;
  }, [triggerAiErrorFix]);

  const handleRequestDevRun = async (entryFile: string, runtime: DevRuntimeKind) => {
    const proj = devProjectRef.current;
    if (!proj) return;
    const desktop = window.vortexDesktop;
    if (!desktop?.isDesktop || !desktop.devPlanRun) {
      showToast(t.devDesktopOnlyRunNote, 'error');
      return;
    }
    const plan = await desktop.devPlanRun({
      projectRoot: proj.path,
      runtime,
      mode: 'run',
      entryFile,
    });
    if (plan.missingRuntime) {
      setDevMissingRuntime(runtime);
      return;
    }
    if (!plan.ok) {
      showToast(plan.error || 'Não foi possível preparar a execução.', 'error');
      return;
    }
    setDevRunPlan(plan);
  };

  const handleRequestDevInstall = (defaultRuntime: DevRuntimeKind) => {
    const proj = devProjectRef.current;
    if (!proj) return;
    const desktop = window.vortexDesktop;
    if (!desktop?.isDesktop || !desktop.devPlanRun) {
      showToast(t.devDesktopOnlyRunNote, 'error');
      return;
    }
    setDevInstallDefaultRuntime(defaultRuntime);
    setDevInstallModalOpen(true);
  };

  const handleReviewDevInstall = async (runtime: DevRuntimeKind, packages: string[]) => {
    const proj = devProjectRef.current;
    setDevInstallModalOpen(false);
    if (!proj) return;
    const desktop = window.vortexDesktop;
    if (!desktop?.isDesktop || !desktop.devPlanRun) {
      showToast(t.devDesktopOnlyRunNote, 'error');
      return;
    }
    const plan = await desktop.devPlanRun({
      projectRoot: proj.path,
      runtime,
      mode: 'install',
      packages,
    });
    if (plan.missingRuntime) {
      setDevMissingRuntime(runtime);
      return;
    }
    if (!plan.ok) {
      showToast(plan.error || 'Não foi possível preparar a instalação.', 'error');
      return;
    }
    setDevRunPlan(plan);
  };

  const handleCancelDevRunPlan = async () => {
    const pendingId = devRunPlan?.confirmationId;
    setDevRunPlan(null);
    if (pendingId && window.vortexDesktop?.devCancelRunPlan) {
      await window.vortexDesktop.devCancelRunPlan(pendingId);
    }
  };

  const handleConfirmDevRun = async (confirmationId: string) => {
    const plan = devRunPlan;
    setDevRunPlan(null);
    const desktop = window.vortexDesktop;
    if (!desktop?.isDesktop || !desktop.devStartRun || !plan) return;

    devRunOutputRef.current = '';
    devRunMetaRef.current = {
      runId: null,
      runtime: plan.runtime || null,
      mode: plan.mode || 'run',
      commandDisplay: plan.commandDisplay || '',
      entryFile: plan.entryFile || '',
      autoFixSent: false,
    };

    setDevRunState({
      status: 'running',
      runId: null,
      runtime: plan.runtime || null,
      mode: plan.mode || 'run',
      commandDisplay: plan.commandDisplay || '',
      entryFile: plan.entryFile || '',
      logs: [],
      exitCode: null,
      durationMs: null,
      missingRuntime: null,
      errorText: '',
    });

    const startRes = await desktop.devStartRun(confirmationId);
    if (!startRes.ok) {
      if (startRes.missingRuntime && plan.runtime) {
        setDevMissingRuntime(plan.runtime);
      }
      setDevRunState((prev) => ({
        ...prev,
        status: 'error',
        missingRuntime: startRes.missingRuntime && plan.runtime ? plan.runtime : null,
        errorText: startRes.error || 'Falha ao executar.',
        logs: [{ type: 'stderr', text: startRes.error || 'Falha ao executar.' }],
      }));
      showToast(startRes.error || 'Falha ao executar comando.', 'error');
      return;
    }
    devRunMetaRef.current.runId = startRes.runId || null;
    setDevRunState((prev) => ({ ...prev, runId: startRes.runId || null }));
  };

  const handleStopDevRun = async () => {
    if (!window.vortexDesktop?.devStopRun) return;
    await window.vortexDesktop.devStopRun();
  };

  const handleClearDevConsole = () => {
    devRunOutputRef.current = '';
    setDevRunState({
      status: 'idle',
      runId: null,
      runtime: null,
      mode: null,
      commandDisplay: '',
      entryFile: '',
      logs: [],
      exitCode: null,
      durationMs: null,
      missingRuntime: null,
      errorText: '',
    });
  };

  const handleFixDevRunError = () => {
    triggerAiErrorFix({
      runtime: devRunState.runtime,
      commandDisplay: devRunState.commandDisplay,
      entryFile: devRunState.entryFile,
      exitCode: devRunState.exitCode,
      output: devRunOutputRef.current || devRunState.errorText,
    });
  };

  const handleCheckMissingRuntimeAgain = async () => {
    if (!devMissingRuntime || !window.vortexDesktop?.devCheckRuntimes) return;
    setDevCheckingRuntime(true);
    try {
      const status = await window.vortexDesktop.devCheckRuntimes();
      const target = devMissingRuntime === 'python' ? status.python : status.node;
      if (target.installed) {
        showToast(
          `${devMissingRuntime === 'python' ? 'Python' : 'Node.js'} detectado (${target.version}).`
        );
        setDevMissingRuntime(null);
      } else {
        showToast(t.devMissingTitle(devMissingRuntime === 'python' ? 'Python' : 'Node.js'), 'error');
      }
    } finally {
      setDevCheckingRuntime(false);
    }
  };

  const handleOpenRuntimeDownload = (url: string) => {
    void openExternalHttps(url).then((res) => {
      if (!res.ok) {
        showToast(res.error || 'Apenas links https:// oficiais são permitidos.', 'error');
      }
    });
  };

  const handleTogglePinConv = async (conv: Conversation) => {
    setOpenConvMenuId(null);
    if (!user) return;
    const nextPinned = !conv.pinned;
    setConversations((prev) =>
      prev
        .map((c) => (c.id === conv.id ? { ...c, pinned: nextPinned } : c))
        .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
    );
    try {
      await touchConversation(user.uid, conv.id, { pinned: nextPinned });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao fixar conversa.', 'error');
    }
  };

  const handleStartRenameConv = (conv: Conversation) => {
    setOpenConvMenuId(null);
    setRenamingConvId(conv.id);
    setRenameDraft(conv.title);
  };

  const handleCommitRenameConv = async (convId: string) => {
    const trimmed = renameDraft.trim().slice(0, 120);
    setRenamingConvId(null);
    if (!user || !trimmed) return;
    const existing = conversations.find((c) => c.id === convId);
    if (!existing || existing.title === trimmed) return;
    setConversations((prev) => prev.map((c) => (c.id === convId ? { ...c, title: trimmed } : c)));
    try {
      await touchConversation(user.uid, convId, { title: trimmed });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erro ao renomear conversa.', 'error');
    }
  };

  const handleRequestDeleteConv = (conv: Conversation) => {
    setOpenConvMenuId(null);
    setDeleteConfirmConv(conv);
  };

  const handleConfirmDeleteConv = async () => {
    const target = deleteConfirmConv;
    setDeleteConfirmConv(null);
    if (!user || !target) return;
    await deleteConversation(user.uid, target.id);
    delete devProjectsByConvRef.current[target.id];

    const nextConvs = conversations.filter((c) => c.id !== target.id);
    setConversations(nextConvs);

    const targetMode: WorkspaceMode = target.mode === 'dev' ? 'dev' : 'chat';
    const remainingInTargetMode = nextConvs.filter(
      (c) => (c.mode === 'dev' ? 'dev' : 'chat') === targetMode
    );
    const allClearedInTab =
      nextConvs.length === 0 ||
      (targetMode === activeTabRef.current && remainingInTargetMode.length === 0);

    if (activeConvId === target.id || allClearedInTab) {
      stopBackgroundVoiceForChatSwitch();
    }

    if (allClearedInTab) {
      cancelActiveWorkspaceSession();
      activeConvIdRef.current = null;
      setActiveConvId(null);
      messagesRef.current = [];
      setMessages([]);
      lastTabConvIdRef.current[targetMode] = null;
      resetDevWorkspaceUi();
      if (floatingPanelEnabledRef.current) {
        markFloatingPanelAutoPaused(true);
        void handleUpdateProfile({ floatingPanelEnabled: false });
      }
      return;
    }

    if (activeConvId === target.id) {
      cancelActiveWorkspaceSession();
      const nextConv = remainingInTargetMode[0] || null;
      const nextId = nextConv?.id || null;
      activeConvIdRef.current = nextId;
      setActiveConvId(nextId);
      messagesRef.current = [];
      setMessages([]);
      lastTabConvIdRef.current[targetMode] = nextId;
      if (targetMode === 'dev') {
        void syncDevProjectForConversation(nextConv);
      } else {
        resetDevWorkspaceUi();
      }
      triggerFloatingPanelRefocus();
    } else if (floatingPanelEnabledRef.current) {
      triggerFloatingPanelRefocus();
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
  const rawActiveConv = conversations.find((c) => c.id === activeConvId);
  const activeConv =
    rawActiveConv && (rawActiveConv.mode === 'dev' ? 'dev' : 'chat') === activeTab
      ? rawActiveConv
      : undefined;
  const displayedProviderId = activeTab === 'dev' ? devModelSelection.provider : profile.activeProvider;
  const providerDisplay =
    displayedProviderId === 'free_gemini'
      ? t.providerFree
      : displayedProviderId === 'openai'
        ? 'ChatGPT'
        : displayedProviderId === 'xai'
          ? 'Grok'
          : displayedProviderId === 'anthropic'
            ? 'Claude'
            : displayedProviderId === 'groq'
              ? 'Groq'
              : 'OpenRouter';
  const displayedModelName =
    activeTab === 'dev'
      ? devModelSelection.model
      : profile.activeProvider === 'free_gemini'
        ? activeModelRuntime && activeModelRuntime !== profile.activeModel
          ? `${profile.activeModel} (${activeModelRuntime})`
          : profile.activeModel
        : profile.activeModel;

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

        {/* Chat / Dev Mode Tabs */}
        <div className="px-3 pb-2.5">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#23262D] bg-[#0F1012] p-1">
            <button
              type="button"
              onClick={() => handleSwitchTab('chat')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'chat'
                  ? 'bg-[#22252C] text-white'
                  : 'text-[#8C94A0] hover:text-white'
              }`}
            >
              <MessageSquare className="h-3.5 w-3.5" />
              <span>{t.tabChatMode}</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchTab('dev')}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                activeTab === 'dev'
                  ? 'bg-[#E53935]/18 text-[#FCA5A5]'
                  : 'text-[#8C94A0] hover:text-white'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>{t.tabDevMode}</span>
            </button>
          </div>
        </div>

        {/* + Button with Dropdown (New chat / Create project) */}
        <div ref={plusMenuRef} className="relative px-3 pb-3">
          <button
            type="button"
            onClick={() => setPlusMenuOpen((v) => !v)}
            className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#2B2E36] bg-[#1B1D22] px-3 py-2 text-xs font-medium text-[#F2F3F5] transition-colors hover:border-[#3A3E48] hover:bg-[#23262D]"
          >
            <span className="flex items-center gap-2">
              <Plus className="h-4 w-4 text-[#E53935]" />
              <span>{activeTab === 'dev' ? t.createProject : t.newChat}</span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-[#7E8794]" />
          </button>

          {plusMenuOpen && (
            <div className="absolute left-3 right-3 top-full z-50 mt-1 overflow-hidden rounded-xl border border-[#2B2E36] bg-[#181A1F] p-1 shadow-2xl">
              <button
                type="button"
                onClick={handleNewChat}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-[#DCE0E8] transition-colors hover:bg-[#23262D] hover:text-white"
              >
                <MessageSquare className="h-3.5 w-3.5 text-[#8E96A4]" />
                <span>{t.newChat}</span>
              </button>
              <button
                type="button"
                onClick={() => void handleCreateProject()}
                className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-xs text-[#FCA5A5] transition-colors hover:bg-[#E53935]/15 hover:text-white"
              >
                <FolderPlus className="h-3.5 w-3.5 text-[#E53935]" />
                <span>{t.createProject}</span>
              </button>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-3 pb-3">
          <p className="mb-2 px-2 text-[11px] font-medium text-[#6C7482]">
            {activeTab === 'dev' ? t.tabDevMode : t.conversations}
          </p>
          {(() => {
            const visibleConvs = conversations
              .filter((c) => (c.mode === 'dev' ? 'dev' : 'chat') === activeTab)
              .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

            if (loadingData) {
              return (
                <div className="space-y-2 px-2">
                  <div className="h-7 animate-pulse rounded-md bg-[#1C1E23]" />
                  <div className="h-7 animate-pulse rounded-md bg-[#1C1E23]" />
                </div>
              );
            }
            if (visibleConvs.length === 0) {
              return <p className="px-2 text-xs text-[#6C7482]">{t.noConversations}</p>;
            }
            return (
              <div className="space-y-0.5">
                {visibleConvs.map((conv) => {
                  const isRenaming = renamingConvId === conv.id;
                  const menuOpen = openConvMenuId === conv.id;
                  return (
                    <div
                      key={conv.id}
                      data-conv-menu-root
                      onClick={() => {
                        if (isRenaming) return;
                        handleSelectConversation(conv);
                      }}
                      className={`group relative flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-2 text-xs transition-colors ${
                        conv.id === activeConvId
                          ? 'bg-[#22252C] text-white'
                          : 'text-[#9AA2AE] hover:bg-[#1A1C21] hover:text-[#E4E7EC]'
                      }`}
                    >
                      {isRenaming ? (
                        <input
                          type="text"
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleCommitRenameConv(conv.id);
                            } else if (e.key === 'Escape') {
                              setRenamingConvId(null);
                            }
                          }}
                          onBlur={() => void handleCommitRenameConv(conv.id)}
                          className="w-full rounded bg-[#0F1012] px-1.5 py-0.5 text-xs text-white focus:outline-none focus:ring-1 focus:ring-[#E53935]"
                        />
                      ) : (
                        <>
                          <span className="flex min-w-0 items-center gap-1.5 pr-1.5">
                            {conv.pinned && (
                              <Pin className="h-3 w-3 shrink-0 text-[#E53935]" />
                            )}
                            <span className="truncate">{conv.title}</span>
                          </span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenConvMenuId((prev) => (prev === conv.id ? null : conv.id));
                            }}
                            aria-label={t.convMenuAria}
                            className={`shrink-0 rounded p-0.5 text-[#8C94A0] transition-opacity hover:bg-[#2B2E36] hover:text-white ${
                              menuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
                            }`}
                          >
                            <MoreHorizontal className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}

                      {menuOpen && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-1 top-full z-50 mt-1 w-36 overflow-hidden rounded-xl border border-[#2B2E36] bg-[#181A1F] p-1 shadow-2xl"
                        >
                          <button
                            type="button"
                            onClick={() => void handleTogglePinConv(conv)}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[#DCE0E8] hover:bg-[#23262D] hover:text-white"
                          >
                            {conv.pinned ? (
                              <>
                                <PinOff className="h-3.5 w-3.5 text-[#8E96A4]" />
                                <span>{t.convUnpin}</span>
                              </>
                            ) : (
                              <>
                                <Pin className="h-3.5 w-3.5 text-[#E53935]" />
                                <span>{t.convPin}</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartRenameConv(conv)}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[#DCE0E8] hover:bg-[#23262D] hover:text-white"
                          >
                            <Pencil className="h-3.5 w-3.5 text-[#8E96A4]" />
                            <span>{t.convRename}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRequestDeleteConv(conv)}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs text-[#FCA5A5] hover:bg-[#E53935]/15 hover:text-white"
                          >
                            <Trash2 className="h-3.5 w-3.5 text-[#E53935]" />
                            <span>{t.convDelete}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            );
          })()}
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
            <span>{t.callAi}</span>
          </button>
          <button
            type="button"
            onClick={() => setActionHistoryOpen(true)}
            className="flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2 text-xs font-medium text-[#9AA2AE] transition-colors hover:bg-[#1B1D22] hover:text-white"
          >
            <span className="flex items-center gap-2.5">
              <History className="h-4 w-4" />
              <span>{t.actionHistory}</span>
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
            <span>{t.cursors}</span>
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
            <span>{t.downloadExtension}</span>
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
              <span>{t.adminPanel}</span>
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
            <span>{t.settings}</span>
          </button>

          <div className="mt-2 flex items-center justify-between border-t border-[#20232A] px-2 pt-2.5">
            <div className="min-w-0">
              <p className="truncate text-xs font-medium text-[#DCE0E8]">
                {profile.displayName || t.userLabel}
              </p>
              <p className="truncate text-[11px] text-[#6C7482]">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                devReadOnlySessionRef.current = false;
                setDevReadOnlySession(false);
                void window.vortexDesktop?.devSetReadOnlySession?.(false);
                void signOut(auth);
              }}
              title={t.signOut}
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
              aria-label={t.openMenu}
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="min-w-0">
              <h1 className="truncate font-display text-sm font-semibold text-white">
                {activeConv?.title || 'Vortex Code'}
              </h1>
              <p className="truncate text-[11px] text-[#8C94A0]">
                <span className="font-medium text-[#DCE0E8]">{displayedModelName}</span> · {providerDisplay} ·{' '}
                {profile.activeModelHasVision ? t.withVision : t.noVision}
                {liveScreenActive ? ` · ${t.liveScreenShort}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isDesktopElectron() && musicStatusLabel && (
              <span
                className={`hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 md:inline-flex max-w-[200px] ${
                  musicStatusLabel === 'Tocando'
                    ? 'border-[#1DB954]/40 bg-[#052E16]/50 text-[#86EFAC]'
                    : 'border-[#3B404C] bg-[#16171A] text-[#DCE0E8]'
                }`}
                title={currentMusicState?.title || musicStatusLabel}
              >
                <span
                  className={`h-2 w-2 rounded-full shrink-0 ${
                    musicStatusLabel === 'Tocando'
                      ? 'bg-[#4ADE80]'
                      : 'animate-pulse bg-[#E53935]'
                  }`}
                />
                <span className="truncate">
                  {musicStatusLabel === 'Tocando' && currentMusicState?.title
                    ? `Tocando: ${currentMusicState.title}`
                    : musicStatusLabel}
                </span>
              </span>
            )}
            {isDesktopElectron() && (
              <button
                type="button"
                onClick={() => {
                  setSettingsTab('extension');
                  setSettingsOpen(true);
                }}
                title={
                  extensionConnected && extensionNeedsReload
                    ? `Extensão v${extensionConnectedVersion} desatualizada — recarregue para v${EXTENSION_VERSION}`
                    : extensionConnected
                      ? `Extensão Vortex Code Bridge v${extensionConnectedVersion || EXTENSION_VERSION} conectada`
                      : 'Extensão desconectada — clique para ver como instalar'
                }
                className={`hidden items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:inline-flex ${
                  extensionConnected && extensionNeedsReload
                    ? 'border-[#F59E0B]/50 bg-[#2E210A]/70 text-[#FCD34D] hover:bg-[#2E210A]'
                    : extensionConnected
                      ? 'border-[#16A34A]/40 bg-[#052E16]/50 text-[#86EFAC] hover:bg-[#052E16]/80'
                      : 'border-[#E53935]/40 bg-[#2A1214]/50 text-[#FCA5A5] hover:bg-[#2A1214]/80'
                }`}
              >
                <span
                  className={`h-2 w-2 rounded-full ${
                    extensionConnected && extensionNeedsReload
                      ? 'bg-[#FBBF24]'
                      : extensionConnected
                        ? 'bg-[#4ADE80]'
                        : 'bg-[#F87171]'
                  }`}
                />
                <span>
                  {extensionConnected && extensionNeedsReload
                    ? `Recarregar v${EXTENSION_VERSION}`
                    : extensionConnected
                      ? `Extensão v${extensionConnectedVersion || EXTENSION_VERSION}`
                      : 'Extensão off'}
                </span>
              </button>
            )}
            {activeTab === 'dev' && (
              <DevModelSelector
                selection={devModelSelection}
                apiKeys={apiKeys}
                hasDesktopGeminiKey={desktopAiStudioStatus.hasKey}
                label={t.devModelLabel}
                onChange={(next) => {
                  setDevModelSelection(next);
                  saveDevModelSelection(next);
                  if (devRateLimitState) {
                    const retryPrompt = devRateLimitState.prompt;
                    const partial = devRateLimitState.partialOutput;
                    setDevRateLimitState(null);
                    devAccumulatedRawRef.current = partial;
                    showToast(`Modelo trocado para ${next.model}. Retomando seu trabalho...`);
                    window.setTimeout(() => {
                      void sendMessageCoreRef.current?.(retryPrompt);
                    }, 120);
                  }
                }}
                onMissingKey={(provider, modelId, modelLabel, hasVision) => {
                  setQuickKeyPrompt({
                    open: true,
                    provider,
                    modelId,
                    modelName: modelLabel,
                    hasVision,
                  });
                }}
              />
            )}
            {activeTab === 'dev' && devReadOnlySession && (
              <button
                type="button"
                onClick={() => {
                  devReadOnlySessionRef.current = false;
                  setDevReadOnlySession(false);
                  void window.vortexDesktop?.devSetReadOnlySession?.(false);
                  showToast('Permissão de leitura da sessão revogada.');
                }}
                title="Clique para revogar a permissão de leitura nesta sessão"
                className="hidden items-center gap-1 rounded-lg border border-[#2B4E6B] bg-[#101C28] px-2.5 py-1 text-[11px] font-medium text-[#7DD3FC] hover:bg-[#172838] whitespace-nowrap shrink-0 lg:inline-flex"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>{t.devReadOnlyActive}</span>
              </button>
            )}
            {activeTab === 'dev' && devProject && (
              <>
                <button
                  type="button"
                  onClick={() => void handleOpenDevPreview()}
                  disabled={devProject.files.every((f) => f.isDirectory)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#E53935] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#DC2626] disabled:opacity-40 whitespace-nowrap shrink-0"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{t.devPreviewButton}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadDevZip()}
                  disabled={devZipLoading || devProject.files.every((f) => f.isDirectory)}
                  className="hidden items-center gap-1.5 rounded-lg border border-[#272A32] bg-[#16171A] px-3 py-1.5 text-xs font-medium text-[#DCE0E8] transition-colors hover:text-white disabled:opacity-40 whitespace-nowrap shrink-0 md:inline-flex"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t.devDownloadCodeZip}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setActionHistoryOpen(true)}
              className="hidden items-center gap-1.5 rounded-lg border border-[#272A32] bg-[#16171A] px-3 py-1.5 text-xs font-medium text-[#9AA2AE] transition-colors hover:text-white whitespace-nowrap shrink-0 sm:inline-flex"
              title={t.actionHistory}
            >
              <History className="h-3.5 w-3.5" />
              <span>{t.actionsBtn}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                markFloatingPanelAutoPaused(false);
                void handleUpdateProfile({
                  floatingPanelEnabled: !profile.floatingPanelEnabled,
                });
              }}
              className={`hidden items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:inline-flex ${
                profile.floatingPanelEnabled
                  ? 'border-[#3B404C] bg-[#22252C] text-white'
                  : 'border-[#272A32] bg-[#16171A] text-[#9AA2AE] hover:text-white'
              }`}
            >
              <Monitor className="h-3.5 w-3.5" />
              <span>{profile.floatingPanelEnabled ? t.panelActive : t.panel}</span>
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
              <span>{t.callBtn}</span>
            </button>
          </div>
        </header>

        {systemConfig?.announcement && (
          <div className="border-b border-[#262932] bg-[#15171C] px-4 py-2 text-center text-xs text-[#C8CDD6]">
            {systemConfig.announcement}
          </div>
        )}

        {activeTab === 'dev' && !devProject && (
          <div className="flex items-center justify-between gap-3 border-b border-[#23262D] bg-[#131418] px-4 py-2 text-xs text-[#9AA2AE] md:px-6">
            <span className="truncate">{t.devNoFolderBanner}</span>
            <button
              type="button"
              onClick={() => void handleCreateProject()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#E53935] px-3 py-1 text-[11px] font-medium text-white hover:bg-[#DC2626] whitespace-nowrap shrink-0"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span>{t.createProject}</span>
            </button>
          </div>
        )}

        {/* Messages + Optional Dev Project Split Panel */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-6 md:px-8">
          <div className="mx-auto w-full max-w-[820px]">
            {messages.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                {activeTab === 'dev' ? (
                  <div className="mb-5 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#2B2E36] bg-[#16171B]">
                    <Code2 className="h-6 w-6 text-[#E53935]" />
                  </div>
                ) : (
                  <VortexLogoMark className="mb-5 h-12 w-12" />
                )}
                <h2 className="font-display text-2xl font-semibold tracking-tight text-white">
                  {activeTab === 'dev' ? t.devWelcomeTitle : t.welcomeTitle}
                </h2>
                <p className="mt-2 max-w-md text-sm text-[#8E96A4]">
                  {activeTab === 'dev' ? t.devWelcomeSubtitle : t.welcomeSubtitle}
                </p>

                {activeTab === 'dev' && !devProject && (
                  <button
                    type="button"
                    onClick={() => void handleCreateProject()}
                    className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#E53935] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#DC2626]"
                  >
                    <FolderPlus className="h-4 w-4" />
                    <span>{t.createProject}</span>
                  </button>
                )}

                <div className="mt-8 grid w-full max-w-2xl grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {(activeTab === 'dev' ? t.devQuickSuggestions : t.quickSuggestions).map((item) => (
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
                        <span>{isUser ? t.userLabel : 'Vortex Code'}</span>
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
                          {((msg.streaming && Boolean(msg.liveStatus)) ||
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
                                      ? msg.liveStatus || t.thinking
                                      : msg.sources && msg.sources.length > 0
                                        ? t.searchedWeb(msg.sources.length)
                                        : t.stepsDone}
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

                          {msg.isError ? (
                            <div className="rounded-xl border border-[#5B2326] bg-[#211214] px-4 py-3 text-xs text-[#FCA5A5]">
                              <p className="leading-relaxed">{msg.content}</p>
                              {msg.failedPrompt && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const retryText = msg.failedPrompt || '';
                                    setMessages((prev) => prev.filter((item) => item.id !== msg.id));
                                    void sendMessageCore(retryText);
                                  }}
                                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg bg-[#E53935] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#DC2626]"
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  <span>{t.retry}</span>
                                </button>
                              )}
                            </div>
                          ) : msg.content ? (
                            <MessageContent
                              content={
                                activeTab === 'dev'
                                  ? stripCodeBlocksForDevChat(msg.content)
                                  : msg.content
                              }
                              sources={msg.sources}
                            />
                          ) : msg.streaming ? (
                            <div className="flex items-center gap-1.5 py-2" aria-label={t.thinking}>
                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#E53935]" />
                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#E53935]/70 [animation-delay:150ms]" />
                              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#E53935]/40 [animation-delay:300ms]" />
                            </div>
                          ) : null}

                          {/* Dev mode: live progress checklist (no code, no file tree in chat) */}
                          {msg.devProgress && msg.devProgress.length > 0 && (
                            <div className="mt-3 rounded-xl border border-[#23262F] bg-[#131519] px-3.5 py-2.5">
                              <div className="space-y-1.5">
                                {msg.devProgress.map((step, idx) => (
                                  <div
                                    key={idx}
                                    className="flex items-center gap-2 text-xs"
                                  >
                                    {step.status === 'done' ? (
                                      <Check className="h-3.5 w-3.5 shrink-0 text-[#4ADE80]" />
                                    ) : step.status === 'error' ? (
                                      <X className="h-3.5 w-3.5 shrink-0 text-[#F87171]" />
                                    ) : (
                                      <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#E53935]" />
                                    )}
                                    <span
                                      className={
                                        step.status === 'done'
                                          ? 'text-[#C8CDD6]'
                                          : step.status === 'error'
                                            ? 'text-[#FCA5A5]'
                                            : 'text-white font-medium'
                                      }
                                    >
                                      {step.label}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          {/* Dev mode: Project Completion Card with Visualizar, Abrir no navegador (127.0.0.1), ZIP & visual review */}
                          {msg.devProjectCard && (
                            <div className="mt-3 rounded-2xl border border-[#282C36] bg-[#14161B] p-4 shadow-lg">
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="flex min-w-0 items-center gap-3">
                                  <div
                                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                                      msg.devProjectCard.compiledOk
                                        ? 'bg-[#16A34A]/15 text-[#4ADE80]'
                                        : 'bg-[#E53935]/15 text-[#FCA5A5]'
                                    }`}
                                  >
                                    <FolderOpen className="h-5 w-5" />
                                  </div>
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold text-white">
                                      {msg.devProjectCard.projectName}
                                    </p>
                                    <p className="text-[11.5px] text-[#8E96A4]">
                                      {msg.devProjectCard.compiledOk
                                        ? t.devProjectReadyLabel
                                        : t.devProjectErrorLabel}{' '}
                                      · {t.devProjectFilesCount(msg.devProjectCard.fileCount)}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex shrink-0 flex-wrap items-center gap-2">
                                  {msg.devProjectCard.compiledOk ? (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => void handleOpenDevPreview(false, msg.id)}
                                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#E53935] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#DC2626]"
                                      >
                                        <Eye className="h-3.5 w-3.5" />
                                        <span>{t.devPreviewButton}</span>
                                      </button>
                                      {window.vortexDesktop?.isDesktop && (
                                        devPreviewServerStatus.running ? (
                                          <button
                                            type="button"
                                            onClick={() => void handleStopDevPreviewServer()}
                                            disabled={devPreviewServerLoading}
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#7F1D1D] bg-[#2D1416] px-3 py-2 text-xs font-medium text-[#FCA5A5] transition-colors hover:bg-[#3F1A1D] disabled:opacity-40"
                                          >
                                            <Square className="h-3 w-3 fill-current" />
                                            <span>{t.devStopServer}</span>
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => void handleStartDevPreviewServer()}
                                            disabled={devPreviewServerLoading}
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#2D313B] bg-[#1C1F26] px-3 py-2 text-xs font-medium text-white transition-colors hover:bg-[#252932] disabled:opacity-40"
                                          >
                                            <ExternalLink className="h-3.5 w-3.5" />
                                            <span>{t.devOpenInBrowser}</span>
                                          </button>
                                        )
                                      )}
                                    </>
                                  ) : msg.devProjectCard.missingNode ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleOfferInstallNode(msg.id)}
                                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#E53935] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#DC2626]"
                                    >
                                      <span>{t.devInstallNodeBtn}</span>
                                    </button>
                                  ) : msg.devProjectCard.needsPackageConfirmation ? (
                                    <button
                                      type="button"
                                      onClick={() => void handleOpenDevPreview(true, msg.id)}
                                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#E53935] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#DC2626]"
                                    >
                                      <PackageCheck className="h-3.5 w-3.5" />
                                      <span>{t.devConfirmPackagesBtn}</span>
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleFixPreviewError(
                                          msg.devProjectCard?.compileError ||
                                            'Erro de compilação no projeto.'
                                        )
                                      }
                                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#E53935] px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-[#DC2626]"
                                    >
                                      <Sparkles className="h-3.5 w-3.5" />
                                      <span>{t.devFixButton}</span>
                                    </button>
                                  )}
                                  {devUndoCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => void handleUndoDevChanges()}
                                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#2D313B] bg-[#1C1F26] px-3 py-2 text-xs font-medium text-[#E4E7EC] transition-colors hover:bg-[#252932] hover:text-white"
                                    >
                                      <Undo2 className="h-3.5 w-3.5" />
                                      <span>{t.devUndoButton}</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => void handleDownloadDevZip()}
                                    disabled={devZipLoading}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#2D313B] bg-[#1C1F26] px-3.5 py-2 text-xs font-medium text-[#E4E7EC] transition-colors hover:bg-[#252932] hover:text-white disabled:opacity-40"
                                  >
                                    <Download className="h-3.5 w-3.5" />
                                    <span>{t.devDownloadCodeZip}</span>
                                  </button>
                                </div>
                              </div>

                              {devPreviewServerStatus.running && devPreviewServerStatus.url && (
                                <p className="mt-2.5 flex items-center gap-1.5 text-[11px] text-[#4ADE80]">
                                  <Globe className="h-3.5 w-3.5 shrink-0" />
                                  <span>{t.devServerActive(devPreviewServerStatus.url)}</span>
                                </p>
                              )}

                              {msg.devProjectCard.needsPackageConfirmation &&
                                msg.devProjectCard.unknownPackages &&
                                msg.devProjectCard.unknownPackages.length > 0 && (
                                  <div className="mt-3 rounded-lg border border-[#5B4523] bg-[#211A12] px-3 py-2 text-xs text-[#FDE68A]">
                                    {t.devUnknownPackagesNotice(
                                      msg.devProjectCard.unknownPackages.join(', ')
                                    )}
                                  </div>
                                )}

                              {!msg.devProjectCard.compiledOk &&
                                msg.devProjectCard.compileError &&
                                !msg.devProjectCard.needsPackageConfirmation && (
                                  <div className="mt-3 rounded-lg border border-[#5B2326] bg-[#211214] px-3 py-2 text-xs text-[#FCA5A5]">
                                    {msg.devProjectCard.compileError}
                                  </div>
                                )}

                              {msg.devProjectCard.compiledOk &&
                                (msg.devProjectCard.desktopScreenshot ||
                                  msg.devProjectCard.mobileScreenshot) && (
                                  <div className="mt-3 border-t border-[#222630] pt-3">
                                    <p className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-[#9AA2AE]">
                                      <Images className="h-3.5 w-3.5 text-[#4ADE80]" />
                                      <span>{t.devReviewScreenshotsLabel}</span>
                                    </p>
                                    <div className="flex flex-wrap items-start gap-2.5">
                                      {msg.devProjectCard.desktopScreenshot && (
                                        <button
                                          type="button"
                                          onClick={() => void handleOpenDevPreview(false, msg.id)}
                                          className="group overflow-hidden rounded-lg border border-[#2A2D36] bg-[#0D0E11] text-left transition-colors hover:border-[#E53935]"
                                        >
                                          <img
                                            src={msg.devProjectCard.desktopScreenshot}
                                            alt={t.devPreviewDesktop}
                                            className="h-20 w-36 object-cover object-top"
                                          />
                                          <span className="block px-2 py-1 text-[10px] text-[#9AA2AE] group-hover:text-white">
                                            {t.devPreviewDesktop}
                                          </span>
                                        </button>
                                      )}
                                      {msg.devProjectCard.mobileScreenshot && (
                                        <button
                                          type="button"
                                          onClick={() => void handleOpenDevPreview(false, msg.id)}
                                          className="group overflow-hidden rounded-lg border border-[#2A2D36] bg-[#0D0E11] text-left transition-colors hover:border-[#E53935]"
                                        >
                                          <img
                                            src={msg.devProjectCard.mobileScreenshot}
                                            alt={t.devPreviewMobile}
                                            className="h-20 w-14 object-cover object-top"
                                          />
                                          <span className="block px-1.5 py-1 text-[10px] text-[#9AA2AE] group-hover:text-white">
                                            {t.devPreviewMobile}
                                          </span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                )}
                            </div>
                          )}

                          {/* Show file change summary only outside Dev card flow */}
                          {activeTab !== 'dev' && msg.devChanges && msg.devChanges.length > 0 && (
                            <div className="mt-3 overflow-hidden rounded-xl border border-[#252830] bg-[#131519]">
                              <div className="flex items-center justify-between border-b border-[#20232C] px-3 py-2 text-[11px] font-medium text-[#C8CDD6]">
                                <span className="flex items-center gap-1.5">
                                  <FileCode2 className="h-3.5 w-3.5 text-[#E53935]" />
                                  <span>{t.devFilesChangedTitle(msg.devChanges.length)}</span>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => void handleDownloadDevZip()}
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#FCA5A5] hover:text-white"
                                >
                                  <Download className="h-3 w-3" />
                                  <span>{t.devDownloadZip}</span>
                                </button>
                              </div>
                              <div className="divide-y divide-[#1D2028]">
                                {msg.devChanges.map((ch) => (
                                  <button
                                    key={ch.path}
                                    type="button"
                                    onClick={() => {
                                      setDevLatestChanges((prev) => ({ ...prev, [ch.path]: ch }));
                                      setDevSelectedPath(ch.path);
                                      setDevSelectedContent(ch.afterContent || ch.beforeContent);
                                      setDevViewMode('diff');
                                      setDevPanelOpen(true);
                                    }}
                                    className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors hover:bg-[#1B1E24]"
                                  >
                                    <span className="flex min-w-0 items-center gap-2">
                                      <span
                                        className={`shrink-0 text-[10px] font-medium ${
                                          ch.error
                                            ? 'text-[#F87171]'
                                            : ch.action === 'create'
                                              ? 'text-[#4ADE80]'
                                              : ch.action === 'delete'
                                                ? 'text-[#F87171]'
                                                : 'text-[#FCD34D]'
                                        }`}
                                      >
                                        {ch.error
                                          ? '!'
                                          : ch.action === 'create'
                                            ? t.devCreatedLabel
                                            : ch.action === 'delete'
                                              ? t.devDeletedLabel
                                              : t.devEditedLabel}
                                      </span>
                                      <span className="truncate font-mono text-[11.5px] text-[#E4E7EC]">
                                        {ch.path}
                                      </span>
                                    </span>
                                    <span className="shrink-0 font-mono text-[10.5px] tabular-nums">
                                      {ch.error ? (
                                        <span className="text-[#F87171]">{ch.error}</span>
                                      ) : (
                                        <>
                                          {ch.addedLines > 0 && (
                                            <span className="text-[#4ADE80]">+{ch.addedLines}</span>
                                          )}
                                          {ch.removedLines > 0 && (
                                            <span className="ml-1.5 text-[#F87171]">-{ch.removedLines}</span>
                                          )}
                                        </>
                                      )}
                                    </span>
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}

                          {!msg.streaming && !msg.isError && msg.content && (
                            <div className="mt-2.5 flex flex-wrap items-center gap-2">
                              <button
                                type="button"
                                onClick={() => void handleCopyAssistant(msg.id, msg.content)}
                                className="inline-flex items-center gap-1.5 rounded-md border border-[#252830] bg-[#141518] px-2.5 py-1 text-[11px] font-medium text-[#9AA2AE] transition-colors hover:border-[#353944] hover:text-white"
                              >
                                {copiedMsgId === msg.id ? (
                                  <>
                                    <Check className="h-3 w-3 text-[#4ADE80]" />
                                    <span className="text-[#86EFAC]">{t.copied}</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    <span>{t.copy}</span>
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
                                    <span>{t.stopVoice}</span>
                                  </>
                                ) : (
                                  <>
                                    <Volume2 className="h-3 w-3" />
                                    <span>{t.listen}</span>
                                  </>
                                )}
                              </button>
                            </div>
                          )}

                          {msg.actionType && msg.actionStatus !== 'none' && (
                            <div className="mt-3 overflow-hidden rounded-xl border border-[#2A2D35] bg-[#141518] text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5">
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
                                        ? actionLiveProgress
                                          ? `${actionLiveProgress.status === 'verifying' ? 'Verificando e abrindo...' : 'Executando...'} (${Math.max(1, Math.floor(actionLiveProgress.elapsedMs / 1000))}s)`
                                          : 'Executando...'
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
                                        let safetyInfo: VortexAction['safety'] | undefined;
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
                                          safetyInfo = prep.safety;
                                        }
                                        const baseAction = norm || actionObj;
                                        setPendingPermission({
                                          action: { ...baseAction, ...(safetyInfo ? { safety: safetyInfo } : {}) },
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
                              {msg.actionStatus === 'running' && actionLiveProgress && (
                                <div className="border-t border-[#22252C] bg-[#0D0E11] px-3.5 py-2.5">
                                  {actionLiveProgress.cwd && (
                                    <p className="mb-1 truncate font-mono text-[10.5px] text-[#7E8794]">
                                      {t.permFolderLabel}: {actionLiveProgress.cwd}
                                    </p>
                                  )}
                                  {actionLiveProgress.requiresUac && (
                                    <p className="mb-1.5 text-[11px] font-medium text-[#FCD34D]">
                                      UAC do Windows ativo apenas para esta tarefa — se o aviso aparecer, autorize no Windows.
                                    </p>
                                  )}
                                  {typeof actionLiveProgress.downloadPercent === 'number' &&
                                    actionLiveProgress.downloadPercent > 0 && (
                                      <div className="mb-2">
                                        <div className="mb-1 flex items-center justify-between text-[10.5px] text-[#9AA2AE]">
                                          <span>Progresso do download</span>
                                          <span className="font-mono tabular-nums">{actionLiveProgress.downloadPercent}%</span>
                                        </div>
                                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1E222A]">
                                          <div
                                            className="h-full rounded-full bg-[#E53935] transition-all duration-200"
                                            style={{ width: `${Math.min(100, Math.max(0, actionLiveProgress.downloadPercent))}%` }}
                                          />
                                        </div>
                                      </div>
                                    )}
                                  <pre className="max-h-36 overflow-y-auto whitespace-pre-wrap break-all font-mono text-[11px] leading-relaxed text-[#A8B0BD]">
                                    {actionLiveProgress.outputTail || 'Aguardando saída do processo...'}
                                  </pre>
                                </div>
                              )}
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

            {activeTab === 'dev' && devRateLimitState && (
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-100">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">
                    Limite atingido em <span className="font-mono">{devRateLimitState.model}</span> (429) — aguardando{' '}
                    <span className="font-semibold tabular-nums">{devRateLimitState.remainingSec}s</span> para retomar sem perder seu trabalho.
                  </p>
                  <p className="mt-0.5 text-[11px] text-amber-200/80">
                    Você também pode trocar de modelo no seletor acima para continuar agora.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const retryPrompt = devRateLimitState.prompt;
                      const partial = devRateLimitState.partialOutput;
                      setDevRateLimitState(null);
                      devAccumulatedRawRef.current = partial;
                      void sendMessageCoreRef.current?.(retryPrompt);
                    }}
                    className="rounded-lg bg-amber-500/25 px-2.5 py-1.5 text-[11px] font-semibold text-amber-50 transition-colors hover:bg-amber-500/35"
                  >
                    Retomar agora
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDevRateLimitState(null);
                      void handleStopEverything();
                    }}
                    className="rounded-lg bg-[#E53935] px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#DC2626]"
                  >
                    Parar
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'dev' && !devRateLimitState && devSavedProgress && !sending && (
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#2B3342] bg-[#14171D] px-3.5 py-2 text-xs text-[#C8CDD6]">
                <div className="min-w-0 flex-1 truncate">
                  <span className="font-medium text-white">Progresso salvo:</span>{' '}
                  <span className="text-[#9AA2AE]">{devSavedProgress.pendingStage}</span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      const resumeText = `Retome exatamente de onde paramos (${devSavedProgress.pendingStage}) sem repetir arquivos já concluídos.`;
                      if (activeConvId) persistDevStageProgress(activeConvId, null);
                      void sendMessageCoreRef.current?.(resumeText);
                    }}
                    className="rounded-lg border border-[#3B4252] bg-[#1E222B] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#282D38]"
                  >
                    Continuar
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (activeConvId) persistDevStageProgress(activeConvId, null);
                    }}
                    className="text-[11px] text-[#7E8794] hover:text-white"
                  >
                    Dispensar
                  </button>
                </div>
              </div>
            )}

            {recorderOpen ? (
              <AudioRecorderBar
                language={language}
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
                    `OK (${provider === 'groq' ? 'Groq Whisper' : 'Gemini'}).`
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
                  activeTab === 'dev'
                    ? t.devPlaceholder
                    : liveScreenActive
                      ? t.placeholderLiveScreen
                      : dictating
                        ? t.placeholderListening
                        : t.placeholderDefault
                }
                aria-label={activeTab === 'dev' ? t.devPlaceholder : t.placeholderDefault}
                className="block w-full min-w-0 min-h-[48px] max-h-[220px] resize-none overflow-y-auto break-words bg-transparent px-1.5 py-2 text-[15px] leading-6 text-[#F2F3F5] placeholder-[#656D7A] focus:outline-none focus-visible:shadow-none"
              />

              <div className="mt-1 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title={t.attachTooltip}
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
                        ? t.screenLockedTooltip
                        : liveScreenActive
                          ? t.screenActiveTooltip
                          : t.screenEnableTooltip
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
                    title={dictating ? t.micStopTooltip : t.micTooltip}
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                      dictating
                        ? 'bg-[#E53935] text-white'
                        : 'text-[#8E96A4] hover:bg-[#23262E] hover:text-white'
                    }`}
                  >
                    {dictating ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  </button>

                  {/* Always-visible Stop button (#48) */}
                  <button
                    type="button"
                    onClick={() => void handleStopEverything()}
                    disabled={
                      !sending &&
                      !runningActionId &&
                      !devRateLimitState &&
                      musicStatusLabel !== 'Procurando...' &&
                      devRunState.status !== 'running'
                    }
                    className={`flex h-9 items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors ${
                      sending ||
                      runningActionId ||
                      devRateLimitState ||
                      musicStatusLabel === 'Procurando...' ||
                      devRunState.status === 'running'
                        ? 'bg-[#E53935] text-white hover:bg-[#DC2626]'
                        : 'border border-[#2A2D35] bg-[#1C1E24] text-[#7E8794] hover:text-white disabled:opacity-45 disabled:cursor-not-allowed'
                    }`}
                    aria-label={t.stopTooltip}
                    title={t.stopTooltip}
                  >
                    <Square className="h-3.5 w-3.5 fill-current" />
                    <span>{t.stop}</span>
                  </button>

                  <button
                    type="submit"
                    disabled={sending || (!input.trim() && !attachment && !liveScreenActive)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F2F3F5] text-[#0F1012] transition-colors hover:bg-white disabled:opacity-35"
                    aria-label={t.sendLabel}
                  >
                    <Send className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </form>
            )}
          </div>
        </div>
          </div>

          {/* Right Dev Project Panel (file tree + code/diff viewer + Download ZIP) */}
          {activeTab === 'dev' && devPanelOpen && (
            <div className="fixed inset-y-14 right-0 z-30 w-full max-w-[380px] shadow-2xl lg:static lg:z-auto lg:w-[380px] lg:shrink-0 lg:shadow-none xl:w-[430px]">
              <DevProjectPanel
                language={language}
                project={devProject}
                selectedPath={devSelectedPath}
                selectedContent={devSelectedContent}
                selectedLoading={devSelectedLoading}
                latestChanges={devLatestChanges}
                viewMode={devViewMode}
                zipLoading={devZipLoading}
                runState={devRunState}
                onChangeViewMode={setDevViewMode}
                onSelectFile={(p) => void handleSelectDevFile(p)}
                onCreateProject={() => void handleCreateProject()}
                onRefreshFiles={() => void handleRefreshDevFiles()}
                onDownloadZip={() => void handleDownloadDevZip()}
                onRequestRun={(entryFile, runtime) => void handleRequestDevRun(entryFile, runtime)}
                onRequestInstall={(rt) => handleRequestDevInstall(rt)}
                onStopRun={() => void handleStopDevRun()}
                onClearConsole={handleClearDevConsole}
                onFixRunError={handleFixDevRunError}
                undoCount={devUndoCount}
                onUndo={() => void handleUndoDevChanges()}
                onClosePanel={() => setDevPanelOpen(false)}
              />
            </div>
          )}
        </div>
      </main>

      <FloatingPanel
        visible={profile.floatingPanelEnabled && !floatingPanelTransitioning && !isDesktopElectron()}
        language={language}
        initialX={profile.floatingPanelX}
        initialY={profile.floatingPanelY}
        hasVision={profile.activeModelHasVision}
        liveScreenActive={liveScreenActive}
        voiceStatus={bgVoiceReconnecting ? 'reconnecting' : bgVoiceStatus}
        audioLevel={bgVoiceLevel}
        statusNote={bgVoiceNote}
        sphereColor={normalizeHexColor(profile.sphereColor, DEFAULT_SPHERE_COLOR)}
        continuousListening={Boolean(profile.continuousListening)}
        micActive={!bgMicMuted && (bgVoiceStatus === 'listening' || bgWakeMicActive)}
        micMuted={bgMicMuted}
        reconnecting={bgVoiceReconnecting}
        warningText={bgVoiceWarning}
        onMoveEnd={(x, y) => void handleUpdateProfile({ floatingPanelX: x, floatingPanelY: y })}
        onClose={() => {
          markFloatingPanelAutoPaused(false);
          void handleUpdateProfile({ floatingPanelEnabled: false });
        }}
        onCancelVoice={handleCancelBackgroundVoice}
        onToggleMic={() => void handleToggleBackgroundVoice()}
        onToggleLiveScreen={handleToggleLiveScreen}
      />

      <VoiceCallModal
        open={voiceCallOpen}
        onClose={handleVoiceCallClose}
        language={language}
        activeProvider={profile.activeProvider}
        voiceProvider={profile.voiceProvider}
        voiceName={profile.voiceName}
        modelName={displayedModelName}
        sphereColor={normalizeHexColor(profile.sphereColor, DEFAULT_SPHERE_COLOR)}
        isAiSpeaking={isAiSpeaking}
        aiAudioLevel={aiAudioLevel}
        isThinking={sending || isPreparingAiSpeech || Boolean(runningActionId)}
        liveStatus={callLiveStatus}
        lastAiReply={lastSpokenReply}
        voiceError={voiceCallError}
        liveScreenActive={liveScreenActive}
        groqApiKey={apiKeys.groq?.apiKey || ''}
        geminiApiKey={apiKeys.gemini_voice?.apiKey || ''}
        hasGeminiKey={Boolean(apiKeys.gemini_voice?.apiKey || desktopAiStudioStatus.hasKey)}
        preferredSttProvider={profile.activeProvider === 'groq' ? 'groq' : 'gemini'}
        musicContext={{
          ...(currentMusicState || {}),
          preferredPlatform: preferredMusicPlatform,
          activePlatform: activeMusicPlatform || undefined,
          recentTracks: recentTracks.slice(0, 20).map((r) => r.title),
        }}
        recentMessages={messages.slice(-20).map((m) => ({
          role: m.role,
          content: m.content,
        }))}
        onSendVoiceMessage={handleVoiceCallSend}
        onStopAiAudio={handleStopAiAudio}
        onExecuteLiveToolCall={handleExecuteLiveToolCall}
        onLiveTurnComplete={handleLiveTurnComplete}
        onGrabLiveScreenFrame={async () => {
          const snap = await grabLiveScreenFrame();
          return snap.ok && snap.base64 ? snap.base64 : null;
        }}
      />

      <PermissionModal
        action={pendingPermission?.action || null}
        language={language}
        onDecision={(decision, reason) => void handlePermissionDecision(decision, reason)}
      />

      <ActionHistoryModal
        open={actionHistoryOpen}
        onClose={() => setActionHistoryOpen(false)}
        language={language}
        entries={actionHistory}
        isDesktop={Boolean(window.vortexDesktop?.isDesktop)}
        onStopAction={(id) => void handleStopSingleAction(id)}
        onClearHistory={() => void handleClearActionHistory()}
      />

      <ConfirmDeleteModal
        open={Boolean(deleteConfirmConv)}
        title={deleteConfirmConv?.title || ''}
        language={language}
        onCancel={() => setDeleteConfirmConv(null)}
        onConfirm={() => void handleConfirmDeleteConv()}
      />

      <CreateProjectModal
        open={createProjectModalOpen}
        language={language}
        onCancel={() => setCreateProjectModalOpen(false)}
        onCreate={(name, templateId) => void handleCreateWebProject(name, templateId)}
      />

      <ConfirmRunModal
        plan={devRunPlan}
        language={language}
        onCancel={() => void handleCancelDevRunPlan()}
        onConfirm={(id) => void handleConfirmDevRun(id)}
      />

      <InstallPackagesModal
        open={devInstallModalOpen}
        defaultRuntime={devInstallDefaultRuntime}
        hasRequirementsTxt={Boolean(
          devProject?.files.some(
            (f) => !f.isDirectory && f.path.toLowerCase() === 'requirements.txt'
          )
        )}
        hasPackageJson={Boolean(
          devProject?.files.some((f) => !f.isDirectory && f.path.toLowerCase() === 'package.json')
        )}
        language={language}
        onCancel={() => setDevInstallModalOpen(false)}
        onReviewCommand={(rt, pkgs) => void handleReviewDevInstall(rt, pkgs)}
      />

      <MissingRuntimeModal
        runtime={devMissingRuntime}
        language={language}
        checking={devCheckingRuntime}
        onClose={() => setDevMissingRuntime(null)}
        onCheckAgain={() => void handleCheckMissingRuntimeAgain()}
        onOpenDownload={handleOpenRuntimeDownload}
        onInstallNode={() => void handleOfferInstallNode()}
      />

      <DevPreviewModal
        open={devPreviewOpen}
        projectName={devProject?.name || 'projeto-vortex'}
        html={devPreviewHtml}
        compiling={devPreviewCompiling}
        compileError={devPreviewError}
        zipLoading={devZipLoading}
        language={language}
        isDesktopApp={Boolean(window.vortexDesktop?.isDesktop)}
        missingNode={devPreviewMissingNode}
        unknownPackages={devPreviewUnknownPackages}
        desktopScreenshot={devPreviewDesktopShot}
        mobileScreenshot={devPreviewMobileShot}
        previewServerStatus={devPreviewServerStatus}
        previewServerLoading={devPreviewServerLoading}
        onClose={() => setDevPreviewOpen(false)}
        onRecompile={() => void handleOpenDevPreview(false)}
        onFixError={handleFixPreviewError}
        onDownloadZip={() => void handleDownloadDevZip()}
        onStartPreviewServer={() => void handleStartDevPreviewServer()}
        onStopPreviewServer={() => void handleStopDevPreviewServer()}
        onInstallNode={() => void handleOfferInstallNode()}
        onConfirmUnknownPackages={() => void handleOpenDevPreview(true)}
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
        extensionConnectedVersion={extensionConnectedVersion}
        extensionNeedsReload={extensionNeedsReload}
        onCheckExtensionStatus={checkExtensionStatus}
        preferredMusicPlatform={preferredMusicPlatform}
        onChangePreferredMusicPlatform={handleChangePreferredMusicPlatform}
        spotifyStatus={spotifyStatus}
        spotifyBusy={spotifyBusy}
        onSpotifyLogin={handleSpotifyLogin}
        onSpotifyLogout={handleSpotifyLogout}
        language={language}
        onChangeLanguage={handleChangeLanguage}
        desktopAiStudioStatus={desktopAiStudioStatus}
        onVerifyDesktopAiStudioKey={handleVerifyDesktopAiStudioKey}
        onRemoveDesktopAiStudioKey={handleRemoveDesktopAiStudioKey}
      />

      <QuickApiKeyModal
        open={Boolean(quickKeyPrompt?.open)}
        provider={quickKeyPrompt?.provider || null}
        modelName={quickKeyPrompt?.modelName}
        onClose={() => setQuickKeyPrompt(null)}
        onSaveKey={handleSaveApiKey}
        onVerified={(provider, modelId) => {
          if (provider === 'free_gemini') {
            void refreshDesktopAiStudioStatus();
          }
          if (modelId) {
            const nextSel: DevModelSelection = {
              provider,
              model: modelId,
              hasVision: quickKeyPrompt?.hasVision ?? true,
            };
            setDevModelSelection(nextSel);
            saveDevModelSelection(nextSel);
          }
          const toResume = quickKeyPrompt?.resumePrompt;
          setQuickKeyPrompt(null);
          showToast('Chave verificada e pronta para uso!');
          if (toResume) {
            window.setTimeout(() => {
              void sendMessageCoreRef.current?.(toResume);
            }, 150);
          }
        }}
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
