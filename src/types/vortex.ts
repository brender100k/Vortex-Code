export const ADMIN_EMAIL = 'brender2028@gmail.com';
export const EXTENSION_VERSION = '1.4.0';

export type ChatProviderId =
  | 'free_gemini'
  | 'openrouter'
  | 'groq'
  | 'openai'
  | 'xai'
  | 'anthropic';

export type ApiKeyProviderId =
  | 'openai'
  | 'xai'
  | 'anthropic'
  | 'groq'
  | 'openrouter'
  | 'cartesia'
  | 'elevenlabs'
  | 'gemini_voice';

export type VoiceProviderId =
  | 'browser'
  | 'gemini_voice'
  | 'cartesia'
  | 'elevenlabs';

export type ActionType =
  | 'open_url'
  | 'play_music'
  | 'youtube_play'
  | 'spotify_play'
  | 'youtube_music_play'
  | 'deezer_play'
  | 'soundcloud_play'
  | 'music_control'
  | 'open_app'
  | 'close_app'
  | 'lock_screen'
  | 'run_command'
  | 'shutdown'
  | 'restart'
  | 'powershell'
  | 'system_power'
  | 'screenshot'
  | 'browser_control'
  | 'alarm_create'
  | 'alarm_list'
  | 'alarm_delete'
  | 'screen_control';

export type MusicPlatform =
  | 'spotify'
  | 'youtube'
  | 'youtube_music'
  | 'deezer'
  | 'soundcloud';

export type MusicPlatformPreference = MusicPlatform | 'ask';

export type FloatingVoiceStatus =
  | 'idle'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'reconnecting'
  | 'error';

export interface RecentTrackEntry {
  title: string;
  artist?: string;
  source?: MusicPlatform | 'none';
  query?: string;
  playedAt: number;
}

export type MusicControlAction =
  | 'pause'
  | 'resume'
  | 'toggle'
  | 'next'
  | 'prev'
  | 'volume_up'
  | 'volume_down'
  | 'mute'
  | 'repeat'
  | 'restart'
  | 'now_playing';

export interface MusicTimingStep {
  step: string;
  ms: number;
}

export interface MusicState {
  title: string;
  artist?: string;
  source: MusicPlatform | 'none';
  playing: boolean;
  volume?: number;
  muted?: boolean;
  repeat?: boolean;
  url?: string;
  updatedAt?: number;
}

export type DesktopExecutorActionType =
  | 'open_app'
  | 'lock_screen'
  | 'run_command'
  | 'shutdown'
  | 'restart'
  | 'alarm_create'
  | 'alarm_list'
  | 'alarm_delete';

export interface CommandLineAnalysis {
  line: string;
  summary: string;
  danger?: string;
}

export interface CommandSafetyAnalysis {
  blocked: boolean;
  blockReason?: string;
  severity: 'safe' | 'caution' | 'danger';
  needsUac: boolean;
  isLongTask: boolean;
  isReadOnly?: boolean;
  requiresAlwaysConfirm?: boolean;
  warnings: string[];
  lines: CommandLineAnalysis[];
}

export interface ActionLiveProgress {
  id: string;
  title: string;
  outputTail: string;
  elapsedMs: number;
  status: 'running' | 'verifying' | 'done';
  requiresUac?: boolean;
  cwd?: string;
  downloadPercent?: number;
  downloadedBytes?: number;
  totalBytes?: number;
}

export interface AlarmItem {
  id: string;
  taskName: string;
  title: string;
  time: string;
  recurrence: 'once' | 'daily' | 'weekdays';
  date?: string;
  nextRunTime?: string;
  state?: string;
}

export type ActionHistoryStatus =
  | 'pending_confirm'
  | 'running'
  | 'success'
  | 'error'
  | 'cancelled'
  | 'stopped'
  | 'blocked';

export interface ActionSourceMeta {
  tainted: boolean;
  reasons: string[];
}

export interface ActionHistoryEntry {
  id: string;
  type: DesktopExecutorActionType | 'screen_control';
  title: string;
  payload: string;
  status: ActionHistoryStatus;
  output: string;
  error?: string;
  exitCode?: number | null;
  durationMs?: number;
  createdAt: string;
  finishedAt?: string;
  sourceBlockedReason?: string;
  cwd?: string;
  reason?: string;
  source?: string;
  sizeBytes?: number;
  signatureStatus?: string;
  installedVersion?: string;
}

export interface ActionExecutionResponse {
  ok: boolean;
  status: ActionHistoryStatus;
  entry: ActionHistoryEntry;
  output: string;
  error?: string;
  exitCode?: number | null;
  durationMs?: number;
  blocked?: boolean;
  stopped?: boolean;
  cancelled?: boolean;
  verifiedInstalled?: boolean;
  installedVersion?: string;
  openedApp?: boolean;
  openedAppDetail?: string;
  uacDenied?: boolean;
}

export type ActionStatus =
  | 'none'
  | 'pending'
  | 'running'
  | 'allowed_once'
  | 'allowed_always'
  | 'denied'
  | 'executed'
  | 'stopped'
  | 'blocked'
  | 'failed';

export interface ProviderModelItem {
  id: string;
  name: string;
  hasVision: boolean;
  isFree?: boolean;
}

export interface ProviderVoiceItem {
  id: string;
  name: string;
  description?: string;
}

export interface ApiKeyRecord {
  ownerId: string;
  providerId: ApiKeyProviderId;
  apiKey: string;
  maskedKey: string;
  items: Array<ProviderModelItem | ProviderVoiceItem>;
  verified: boolean;
  updatedAt?: unknown;
}

export interface UserProfile {
  ownerId: string;
  email: string;
  displayName: string;
  activeProvider: ChatProviderId;
  activeModel: string;
  activeModelHasVision: boolean;
  voiceProvider: VoiceProviderId;
  voiceId: string;
  voiceName: string;
  floatingPanelEnabled: boolean;
  floatingPanelX: number;
  floatingPanelY: number;
  runInBackground: boolean;
  cursorId?: string;
  cursorOnWindows?: boolean;
  sphereColor?: string;
  continuousListening?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SystemConfig {
  announcement: string;
  extensionVersion: string;
  maintenanceMode: boolean;
  updatedBy: string;
  updatedAt?: unknown;
}

export interface PermissionRule {
  ownerId: string;
  actionKey: string;
  label: string;
  decision: 'always';
  createdAt?: unknown;
}

export type WorkspaceMode = 'chat' | 'dev';

export interface DevProjectFileEntry {
  path: string;
  size: number;
  isDirectory: boolean;
}

export interface DevFileChange {
  path: string;
  action: 'create' | 'edit' | 'delete';
  beforeContent: string;
  afterContent: string;
  addedLines: number;
  removedLines: number;
  error?: string;
}

export interface DevProjectInfo {
  name: string;
  path: string;
  isDesktopFolder: boolean;
  files: DevProjectFileEntry[];
}

export type DevRuntimeKind = 'python' | 'node';
export type DevRunMode = 'run' | 'install';

export interface DevRuntimeInfo {
  installed: boolean;
  version: string;
  binary: string;
  canInstallPackages: boolean;
}

export interface DevRuntimesStatus {
  python: DevRuntimeInfo;
  node: DevRuntimeInfo;
}

export interface DevRunPlan {
  ok: boolean;
  confirmationId?: string;
  runtime?: DevRuntimeKind;
  mode?: DevRunMode;
  cwd?: string;
  entryFile?: string;
  packages?: string[];
  commandDisplay?: string;
  missingRuntime?: boolean;
  error?: string;
}

export interface DevRunEvent {
  runId: string;
  type: 'stdout' | 'stderr' | 'status' | 'exit';
  text?: string;
  exitCode?: number | null;
  signal?: string | null;
  stopped?: boolean;
  durationMs?: number;
  error?: string;
}

export interface DevRunState {
  status: 'idle' | 'running' | 'success' | 'error' | 'stopped';
  runId: string | null;
  runtime: DevRuntimeKind | null;
  mode: DevRunMode | null;
  commandDisplay: string;
  entryFile: string;
  logs: Array<{ type: 'stdout' | 'stderr' | 'meta'; text: string }>;
  exitCode: number | null;
  durationMs: number | null;
  missingRuntime: DevRuntimeKind | null;
  errorText: string;
}

export interface DevCompileResult {
  ok: boolean;
  html?: string;
  mode?: 'static' | 'build' | 'virtual';
  errors: string[];
  warnings: string[];
  errorSummaryPt?: string;
  missingNode?: boolean;
  needsPackageConfirmation?: boolean;
  unknownPackages?: string[];
  whiteScreenDetected?: boolean;
  consoleErrors?: string[];
  brokenLinks?: string[];
  desktopOverflow?: boolean;
  mobileOverflow?: boolean;
  testedButtons?: number;
  testedLinks?: number;
  brokenImages?: string[];
  desktopScreenshot?: string;
  mobileScreenshot?: string;
}

export interface DevPreviewServerStatus {
  running: boolean;
  url: string;
  port: number;
  projectRoot: string;
  mode?: 'dist' | 'static';
}

export interface DevProgressItem {
  label: string;
  status: 'done' | 'active' | 'error';
}

export interface DevProjectCardData {
  projectName: string;
  fileCount: number;
  compiledOk: boolean;
  compileError?: string;
  missingNode?: boolean;
  needsPackageConfirmation?: boolean;
  unknownPackages?: string[];
  desktopScreenshot?: string;
  mobileScreenshot?: string;
  testedButtons?: number;
  testedLinks?: number;
  brokenImages?: string[];
  brokenLinks?: string[];
  consoleErrors?: string[];
  desktopOverflow?: boolean;
  mobileOverflow?: boolean;
  canUndo?: boolean;
  attempts: number;
  readyAt: string;
}

export interface Conversation {
  id: string;
  ownerId: string;
  title: string;
  model: string;
  provider: ChatProviderId;
  pinned?: boolean;
  mode?: WorkspaceMode;
  projectName?: string;
  projectPath?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VortexAction {
  type: ActionType;
  title: string;
  payload: string;
  description?: string;
  installTarget?: string;
  cwd?: string;
  reason?: string;
  source?: string;
  sizeBytes?: number;
  signatureStatus?: string;
  requiresUac?: boolean;
  attempt?: number;
  maxAttempts?: number;
  safety?: CommandSafetyAnalysis;
}

export interface AttachmentPayload {
  name: string;
  mimeType: string;
  kind: 'image' | 'pdf' | 'text';
  base64?: string;
  dataUrl?: string;
  textContent?: string;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  role: 'user' | 'assistant';
  content: string;
  hasAttachment: boolean;
  attachmentName: string;
  actionStatus: ActionStatus;
  actionType: string;
  actionTitle: string;
  actionPayload: string;
  createdAt?: unknown;
  /** Transient local preview data URL (never persisted to Firestore). */
  localImagePreview?: string;
  /** Transient real-time UI metadata (never persisted to Firestore). */
  sources?: Array<{ url: string; title?: string }>;
  activityLog?: string[];
  thoughtSummary?: string;
  streaming?: boolean;
  liveStatus?: string;
  isError?: boolean;
  failedPrompt?: string;
  modelUsed?: string;
  devChanges?: DevFileChange[];
  devProgress?: DevProgressItem[];
  devProjectCard?: DevProjectCardData;
}

export interface ProviderCatalogMeta {
  id: ApiKeyProviderId;
  name: string;
  company: string;
  description: string;
  getApiUrl: string;
  keyPlaceholder: string;
  kind: 'chat' | 'voice' | 'free';
}

export const PAID_CHAT_PROVIDERS: ProviderCatalogMeta[] = [
  {
    id: 'openai',
    name: 'ChatGPT',
    company: 'OpenAI',
    description: 'Modelos GPT com suporte a código avançado e visão multimodal.',
    getApiUrl: 'https://platform.openai.com/api-keys',
    keyPlaceholder: 'sk-proj-...',
    kind: 'chat',
  },
  {
    id: 'xai',
    name: 'Grok',
    company: 'xAI',
    description: 'Modelos Grok de raciocínio rápido e visão da xAI.',
    getApiUrl: 'https://console.x.ai/',
    keyPlaceholder: 'xai-...',
    kind: 'chat',
  },
  {
    id: 'anthropic',
    name: 'Claude',
    company: 'Anthropic',
    description: 'Modelos Claude voltados para engenharia de software e análise.',
    getApiUrl: 'https://console.anthropic.com/settings/keys',
    keyPlaceholder: 'sk-ant-...',
    kind: 'chat',
  },
  {
    id: 'groq',
    name: 'Groq',
    company: 'GroqCloud',
    description: 'Inferência ultrarrápida (Groq com Q) para Llama, Qwen e modelos com visão.',
    getApiUrl: 'https://console.groq.com/keys',
    keyPlaceholder: 'gsk_...',
    kind: 'chat',
  },
];

export const FREE_PROVIDER_KEYS: ProviderCatalogMeta[] = [
  {
    id: 'openrouter',
    name: 'OpenRouter Gratuitos',
    company: 'OpenRouter',
    description: 'Chave gratuita que desbloqueia dezenas de modelos :free da comunidade.',
    getApiUrl: 'https://openrouter.ai/keys',
    keyPlaceholder: 'sk-or-v1-...',
    kind: 'free',
  },
];

export const VOICE_PROVIDERS: ProviderCatalogMeta[] = [
  {
    id: 'cartesia',
    name: 'Cartesia',
    company: 'Cartesia Sonic',
    description: 'Voz neural de baixa latência ideal para o modo ligação.',
    getApiUrl: 'https://play.cartesia.ai/keys',
    keyPlaceholder: 'sk_car_...',
    kind: 'voice',
  },
  {
    id: 'elevenlabs',
    name: 'ElevenLabs',
    company: 'ElevenLabs',
    description: 'Libera 6 vozes selecionadas (3 masculinas grossas e 3 femininas).',
    getApiUrl: 'https://elevenlabs.io/app/settings/api-keys',
    keyPlaceholder: 'sk_...',
    kind: 'voice',
  },
  {
    id: 'gemini_voice',
    name: 'Gemini Vozes (HTTP / AI Studio)',
    company: 'Google AI Studio',
    description: 'Libera 3 vozes nativas do Gemini após verificar uma chave real do AI Studio.',
    getApiUrl: 'https://aistudio.google.com/apikey',
    keyPlaceholder: 'AIza...',
    kind: 'voice',
  },
];

export const BUILTIN_FREE_MODELS: Array<{
  provider: ChatProviderId;
  id: string;
  name: string;
  hasVision: boolean;
  note: string;
}> = [
  {
    provider: 'free_gemini',
    id: 'gemini-helium',
    name: 'Gemini Flash (Integrado)',
    hasVision: true,
    note: 'Resposta rápida, visão ao vivo da tela e análise de arquivos.',
  },
  {
    provider: 'free_gemini',
    id: 'gemini-3.5-flash-lite',
    name: 'Gemini Flash Lite (Ultra Rápido)',
    hasVision: true,
    note: 'Menor latência para conversas ágeis e modo ligação.',
  },
];

export const GEMINI_TTS_VOICES: ProviderVoiceItem[] = [
  { id: 'Charon', name: 'Charon', description: 'Homem · Voz grave e serena' },
  { id: 'Kore', name: 'Kore', description: 'Mulher · Voz clara e natural' },
  { id: 'Puck', name: 'Puck', description: 'Dinâmica e expressiva' },
];

export const ELEVENLABS_CURATED_VOICES: ProviderVoiceItem[] = [
  { id: 'pNInz6obpgDQGcFmaJgB', name: 'Adam', description: 'Homem · Voz grossa e marcante' },
  { id: 'VR6AewLTigWG4xSOukaG', name: 'Arnold', description: 'Homem · Voz grossa e profunda' },
  { id: 'ErXwobaYiN019PkySvjV', name: 'Antoni', description: 'Homem · Voz firme e encorpada' },
  { id: '21m00Tcm4TlvDq8ikWAM', name: 'Rachel', description: 'Mulher · Voz suave e clara' },
  { id: 'EXAVITQu4vr4xnSDxMaL', name: 'Bella', description: 'Mulher · Voz calorosa e natural' },
  { id: 'MF3mGyEYCl7XYWbV9V6O', name: 'Elli', description: 'Mulher · Voz jovem e expressiva' },
];

export const ACTION_LABELS: Record<string, string> = {
  open_url: 'Abrir sites e URLs no navegador',
  play_music: 'Tocar músicas pela extensão na plataforma escolhida',
  youtube_play: 'Tocar músicas no YouTube pela aba dedicada',
  spotify_play: 'Tocar músicas no Spotify Web/API pela aba dedicada',
  youtube_music_play: 'Tocar músicas no YouTube Music pela aba dedicada',
  deezer_play: 'Tocar músicas no Deezer pela aba dedicada',
  soundcloud_play: 'Tocar músicas no SoundCloud pela aba dedicada',
  music_control: 'Controlar música (pausar, próxima, volume, repetir)',
  open_app: 'Abrir aplicativos do Windows',
  close_app: 'Fechar aplicativos do Windows',
  lock_screen: 'Bloquear a tela do Windows',
  run_command: 'Executar comando PowerShell no Windows',
  shutdown: 'Desligar o computador (confirmação de 30s)',
  restart: 'Reiniciar o computador (confirmação de 30s)',
  powershell: 'Executar comandos no PowerShell do Windows',
  system_power: 'Desligar, reiniciar, suspender ou bloquear a tela do computador',
  screenshot: 'Capturar ou ver a tela do PC ao vivo',
  browser_control: 'Controlar abas pela extensão (Opera GX / Chrome / Edge)',
  alarm_create: 'Criar alarme no Agendador de Tarefas do Windows',
  alarm_list: 'Listar alarmes do Agendador de Tarefas do Windows',
  alarm_delete: 'Apagar alarme do Agendador de Tarefas do Windows',
  screen_control: 'Clicar, rolar e digitar na tela do computador (mouse e teclado)',
};

export interface VortexDesktopBridge {
  isDesktop: boolean;
  platform: string;
  runPowerShell: (command: string) => Promise<{ ok: boolean; output: string; error?: string }>;
  openApp: (target: string) => Promise<{ ok: boolean; error?: string }>;
  closeApp: (name: string) => Promise<{ ok: boolean; error?: string }>;
  systemPower: (mode: 'shutdown' | 'restart' | 'sleep' | 'lock') => Promise<{ ok: boolean; error?: string }>;
  openExternal: (
    url: string,
    options?: { apiProviderId?: ApiKeyProviderId }
  ) => Promise<{ ok: boolean; error?: string }>;
  captureScreen: () => Promise<{
    ok: boolean;
    dataUrl?: string;
    displayWidth?: number;
    displayHeight?: number;
    error?: string;
  }>;
  screenControl?: (input: {
    op: 'click' | 'double_click' | 'right_click' | 'move' | 'type' | 'key' | 'hotkey' | 'scroll';
    x?: number;
    y?: number;
    coordSpace?: 'norm1000' | 'px';
    text?: string;
    key?: string;
    pressEnter?: boolean;
    direction?: 'up' | 'down';
    amount?: number;
    target?: string;
  }) => Promise<{
    ok: boolean;
    summary?: string;
    error?: string;
    pixelX?: number;
    pixelY?: number;
    displayWidth?: number;
    displayHeight?: number;
    dataUrl?: string;
  }>;
  sendBrowserCommand: (payload: Record<string, unknown>) => Promise<{
    ok: boolean;
    message?: string;
    confirmed?: boolean;
    playing?: boolean;
    title?: string;
    url?: string;
    source?: string;
    error?: string;
  }>;
  playMusic: (input: {
    platform: MusicPlatform;
    query: string;
    newTab?: boolean;
    focus?: boolean;
    excludeTracks?: string[];
  }) => Promise<{
    ok: boolean;
    confirmed: boolean;
    playing?: boolean;
    source: MusicPlatform | 'none';
    notLoggedIn?: boolean;
    spotifyApiAttempted?: boolean;
    requiresPremium?: boolean;
    noActiveDevice?: boolean;
    canAskSwitch?: boolean;
    via?: 'extension' | 'spotify_api';
    title?: string;
    artist?: string;
    url?: string;
    message?: string;
    error?: string;
    timings?: MusicTimingStep[];
    reusedTab?: boolean;
  }>;
  musicControl?: (action: MusicControlAction) => Promise<{
    ok: boolean;
    action: MusicControlAction;
    playing?: boolean;
    title?: string;
    artist?: string;
    source?: MusicPlatform | 'none';
    volume?: number;
    muted?: boolean;
    repeat?: boolean;
    url?: string;
    error?: string;
    timings?: MusicTimingStep[];
  }>;
  getMusicState?: () => Promise<MusicState | null>;
  spotifyStatus?: () => Promise<{
    connected: boolean;
    configured: boolean;
    displayName?: string;
    product?: string;
  }>;
  spotifyLogin?: () => Promise<{
    ok: boolean;
    connected?: boolean;
    displayName?: string;
    product?: string;
    error?: string;
  }>;
  spotifyLogout?: () => Promise<{ ok: boolean }>;
  onSpotifyAuthChange?: (
    callback: (status: { connected: boolean; displayName?: string; product?: string }) => void
  ) => () => void;
  setFloatingPanel: (enabled: boolean) => Promise<void>;
  setBackgroundMode: (enabled: boolean) => Promise<void>;
  setAuthState?: (signedIn: boolean) => Promise<void>;
  syncFloatingState?: (state: {
    hasVision: boolean;
    liveScreenActive: boolean;
    status?: FloatingVoiceStatus;
    audioLevel?: number;
    note?: string;
    sphereColor?: string;
    continuousListening?: boolean;
    micActive?: boolean;
    micMuted?: boolean;
    reconnecting?: boolean;
    warning?: string;
  }) => void;
  getExtensionStatus: () => Promise<{
    connected: boolean;
    clients: number;
    version?: string;
    connectedVersion?: string;
    needsReload?: boolean;
  }>;
  onExtensionStatusChange?: (
    callback: (status: {
      connected: boolean;
      clients: number;
      version?: string;
      connectedVersion?: string;
      needsReload?: boolean;
    }) => void
  ) => () => void;
  getAiStudioKeyStatus?: () => Promise<{
    hasKey: boolean;
    verified: boolean;
    maskedKey: string;
    encryptionAvailable: boolean;
  }>;
  verifyAndSaveAiStudioKey?: (apiKey: string) => Promise<{
    ok: boolean;
    message?: string;
    error?: string;
    maskedKey?: string;
    hasKey?: boolean;
    verified?: boolean;
    encryptionAvailable?: boolean;
    flashModel?: string;
    flashLiteModel?: string;
  }>;
  removeAiStudioKey?: () => Promise<{ ok: boolean }>;
  listProviderKeys?: () => Promise<{
    ok: boolean;
    encryptionAvailable: boolean;
    keys: Record<
      string,
      {
        providerId: string;
        maskedKey: string;
        hasKey: boolean;
        verified: boolean;
        items: Array<ProviderModelItem | ProviderVoiceItem>;
      }
    >;
  }>;
  saveProviderKey?: (payload: {
    providerId: ApiKeyProviderId | 'free_gemini';
    apiKey: string;
    items: Array<ProviderModelItem | ProviderVoiceItem>;
  }) => Promise<{
    ok: boolean;
    error?: string;
    encryptionAvailable?: boolean;
    providerId?: string;
    maskedKey?: string;
    items?: Array<ProviderModelItem | ProviderVoiceItem>;
    verified?: boolean;
  }>;
  removeProviderKey?: (providerId: ApiKeyProviderId | 'free_gemini') => Promise<{ ok: boolean }>;
  applyWindowsCursor?: (
    curBase64: string,
    cursorId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  restoreWindowsCursor?: () => Promise<{ ok: boolean; error?: string }>;
  onQuickAction?: (callback: (action: 'mic' | 'mic_cancel' | 'screenshot' | 'close_floating') => void) => () => void;
  prepareAction?: (input: {
    action: VortexAction;
    sourceMeta?: ActionSourceMeta;
  }) => Promise<{
    ok: boolean;
    confirmationId?: string;
    cwd?: string;
    entry?: ActionHistoryEntry;
    blocked?: boolean;
    error?: string;
    safety?: CommandSafetyAnalysis;
  }>;
  executeAction?: (input: {
    action: VortexAction;
    confirmationId?: string;
    confirmed?: boolean;
    sessionReadOnlyApproved?: boolean;
    sourceMeta?: ActionSourceMeta;
  }) => Promise<ActionExecutionResponse>;
  cancelPendingAction?: (confirmationId: string, reason?: string) => Promise<{ ok: boolean; entry?: ActionHistoryEntry }>;
  stopAction?: (actionId?: string) => Promise<{ ok: boolean; stoppedCount: number }>;
  onActionProgress?: (callback: (progress: ActionLiveProgress) => void) => () => void;
  getActionHistory?: () => Promise<ActionHistoryEntry[]>;
  clearActionHistory?: () => Promise<{ ok: boolean }>;
  onActionHistoryUpdate?: (callback: (entries: ActionHistoryEntry[]) => void) => () => void;
  devSetReadOnlySession?: (enabled: boolean) => Promise<{ ok: boolean; enabled: boolean }>;
  devVerifySignature?: (filePath: string) => Promise<{
    ok: boolean;
    status: string;
    isValid: boolean;
    sizeBytes?: number;
    publisher?: string;
    issuer?: string;
    thumbprint?: string;
    error?: string;
  }>;
  devDownloadOfficialInstaller?: (input: { url: string; fileName?: string }) => Promise<{
    ok: boolean;
    filePath?: string;
    source?: string;
    sizeBytes?: number;
    signatureStatus?: string;
    publisher?: string;
    error?: string;
  }>;
  alarmCreate?: (input: {
    title: string;
    time: string;
    recurrence?: 'once' | 'daily' | 'weekdays';
    date?: string;
  }) => Promise<{ ok: boolean; alarm?: AlarmItem; message?: string; error?: string }>;
  alarmList?: () => Promise<{ ok: boolean; alarms: AlarmItem[]; error?: string }>;
  alarmDelete?: (query: string) => Promise<{ ok: boolean; deletedCount?: number; message?: string; error?: string }>;
  devSelectProjectFolder?: () => Promise<{
    ok: boolean;
    cancelled?: boolean;
    name?: string;
    path?: string;
    files?: DevProjectFileEntry[];
    error?: string;
  }>;
  devListProjectFiles?: (projectRoot: string) => Promise<{
    ok: boolean;
    files: DevProjectFileEntry[];
    error?: string;
  }>;
  devReadProjectFile?: (
    projectRoot: string,
    relPath: string
  ) => Promise<{ ok: boolean; content?: string; error?: string }>;
  devApplyProjectChanges?: (
    projectRoot: string,
    changes: Array<{ path: string; action: 'create' | 'edit' | 'delete'; content?: string }>
  ) => Promise<{ ok: boolean; results: DevFileChange[]; error?: string }>;
  devDownloadProjectZip?: (
    projectRoot: string,
    projectName?: string
  ) => Promise<{ ok: boolean; cancelled?: boolean; savedPath?: string; fileCount?: number; error?: string }>;
  devCheckRuntimes?: () => Promise<DevRuntimesStatus>;
  devPlanRun?: (input: {
    projectRoot: string;
    runtime: DevRuntimeKind;
    mode: DevRunMode;
    entryFile?: string;
    packages?: string[];
  }) => Promise<DevRunPlan>;
  devStartRun?: (confirmationId: string) => Promise<{
    ok: boolean;
    runId?: string;
    missingRuntime?: boolean;
    error?: string;
  }>;
  devCancelRunPlan?: (confirmationId: string) => Promise<{ ok: boolean }>;
  devStopRun?: () => Promise<{ ok: boolean; stopped: boolean }>;
  onDevRunEvent?: (callback: (event: DevRunEvent) => void) => () => void;
  devCompileProject?: (
    projectRoot: string,
    options?: { confirmUnknownPackages?: boolean }
  ) => Promise<DevCompileResult>;
  devStartPreviewServer?: (projectRoot: string) => Promise<{
    ok: boolean;
    url?: string;
    port?: number;
    mode?: 'dist' | 'static';
    error?: string;
  }>;
  devStopPreviewServer?: () => Promise<{ ok: boolean; stopped: boolean }>;
  devGetPreviewServerStatus?: () => Promise<DevPreviewServerStatus>;
}

declare global {
  interface Window {
    vortexDesktop?: VortexDesktopBridge;
  }
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (trimmed.length <= 8) return '••••••••';
  return `${trimmed.slice(0, 4)}••••${trimmed.slice(-4)}`;
}

export function isModelVisionCapable(id: string): boolean {
  const lower = id.toLowerCase();
  if (lower.includes('whisper') || lower.includes('tts') || lower.includes('embed') || lower.includes('moderation')) {
    return false;
  }
  return (
    lower.includes('vision') ||
    lower.includes('gpt-4o') ||
    lower.includes('gpt-4.1') ||
    lower.includes('gpt-5') ||
    lower.includes('o1') ||
    lower.includes('o3') ||
    lower.includes('o4') ||
    lower.includes('claude-3') ||
    lower.includes('claude-4') ||
    lower.includes('sonnet') ||
    lower.includes('opus') ||
    lower.includes('haiku') ||
    lower.includes('gemini') ||
    lower.includes('grok-2-vision') ||
    lower.includes('grok-3') ||
    lower.includes('grok-4') ||
    lower.includes('llama-4') ||
    lower.includes('scout') ||
    lower.includes('maverick') ||
    lower.includes('llava') ||
    lower.includes('vl') ||
    lower.includes('pixtral') ||
    lower.includes('qwen2.5-vl') ||
    lower.includes('gemma-3')
  );
}
