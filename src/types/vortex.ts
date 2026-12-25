export const ADMIN_EMAIL = 'brender2028@gmail.com';
export const EXTENSION_VERSION = '1.2.0';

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
  | 'youtube_play'
  | 'spotify_play'
  | 'open_app'
  | 'close_app'
  | 'lock_screen'
  | 'run_command'
  | 'shutdown'
  | 'restart'
  | 'powershell'
  | 'system_power'
  | 'screenshot'
  | 'browser_control';

export type DesktopExecutorActionType =
  | 'open_app'
  | 'lock_screen'
  | 'run_command'
  | 'shutdown'
  | 'restart';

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
  type: DesktopExecutorActionType;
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

export interface Conversation {
  id: string;
  ownerId: string;
  title: string;
  model: string;
  provider: ChatProviderId;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VortexAction {
  type: ActionType;
  title: string;
  payload: string;
  description?: string;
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
  youtube_play: 'Abrir e buscar vídeos/músicas no YouTube',
  spotify_play: 'Abrir e tocar músicas no Spotify (App ou Web)',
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
};

export interface VortexDesktopBridge {
  isDesktop: boolean;
  platform: string;
  runPowerShell: (command: string) => Promise<{ ok: boolean; output: string; error?: string }>;
  openApp: (target: string) => Promise<{ ok: boolean; error?: string }>;
  closeApp: (name: string) => Promise<{ ok: boolean; error?: string }>;
  systemPower: (mode: 'shutdown' | 'restart' | 'sleep' | 'lock') => Promise<{ ok: boolean; error?: string }>;
  openExternal: (url: string) => Promise<{ ok: boolean }>;
  captureScreen: () => Promise<{ ok: boolean; dataUrl?: string; error?: string }>;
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
  playMusic: (input: { platform: 'spotify' | 'youtube'; query: string }) => Promise<{
    ok: boolean;
    confirmed: boolean;
    source: 'spotify' | 'youtube' | 'none';
    fallbackFrom?: 'spotify';
    spotifyReason?: string;
    title?: string;
    url?: string;
    message?: string;
    error?: string;
  }>;
  setFloatingPanel: (enabled: boolean) => Promise<void>;
  setBackgroundMode: (enabled: boolean) => Promise<void>;
  setAuthState?: (signedIn: boolean) => Promise<void>;
  syncFloatingState?: (state: { hasVision: boolean; liveScreenActive: boolean }) => void;
  getExtensionStatus: () => Promise<{ connected: boolean; clients: number; version?: string }>;
  onExtensionStatusChange?: (
    callback: (status: { connected: boolean; clients: number; version?: string }) => void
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
  applyWindowsCursor?: (
    curBase64: string,
    cursorId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  restoreWindowsCursor?: () => Promise<{ ok: boolean; error?: string }>;
  onQuickAction?: (callback: (action: 'mic' | 'screenshot' | 'close_floating') => void) => () => void;
  prepareAction?: (input: {
    action: VortexAction;
    sourceMeta?: ActionSourceMeta;
  }) => Promise<{ ok: boolean; confirmationId?: string; entry?: ActionHistoryEntry; blocked?: boolean; error?: string }>;
  executeAction?: (input: {
    action: VortexAction;
    confirmationId?: string;
    confirmed?: boolean;
    sourceMeta?: ActionSourceMeta;
  }) => Promise<ActionExecutionResponse>;
  cancelPendingAction?: (confirmationId: string, reason?: string) => Promise<{ ok: boolean; entry?: ActionHistoryEntry }>;
  stopAction?: (actionId?: string) => Promise<{ ok: boolean; stoppedCount: number }>;
  getActionHistory?: () => Promise<ActionHistoryEntry[]>;
  clearActionHistory?: () => Promise<{ ok: boolean }>;
  onActionHistoryUpdate?: (callback: (entries: ActionHistoryEntry[]) => void) => () => void;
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
