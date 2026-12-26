export type AppLanguage = 'pt' | 'en' | 'es' | 'fr';

export const APP_LANGUAGE_STORAGE_KEY = 'vortex_app_language';

export const LANGUAGE_OPTIONS: Array<{
  id: AppLanguage;
  label: string;
  nativeLabel: string;
  locale: string;
  speechLocale: string;
}> = [
  { id: 'pt', label: 'Português', nativeLabel: 'Português (BR)', locale: 'pt-BR', speechLocale: 'pt-BR' },
  { id: 'en', label: 'English', nativeLabel: 'English', locale: 'en-US', speechLocale: 'en-US' },
  { id: 'es', label: 'Español', nativeLabel: 'Español', locale: 'es-ES', speechLocale: 'es-ES' },
  { id: 'fr', label: 'Français', nativeLabel: 'Français', locale: 'fr-FR', speechLocale: 'fr-FR' },
];

export function getSavedLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'pt';
  try {
    const raw = window.localStorage.getItem(APP_LANGUAGE_STORAGE_KEY);
    if (raw === 'pt' || raw === 'en' || raw === 'es' || raw === 'fr') return raw;
  } catch {
    // ignore
  }
  return 'pt';
}

export function saveLanguage(lang: AppLanguage): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(APP_LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // ignore
  }
}

export function getSpeechLocale(lang: AppLanguage): string {
  return LANGUAGE_OPTIONS.find((o) => o.id === lang)?.speechLocale || 'pt-BR';
}

/**
 * Lightweight heuristic so TTS speaks English, Spanish, French, or Portuguese
 * replies using a matching voice automatically.
 */
export function detectTextLanguage(text: string, fallback: AppLanguage = 'pt'): string {
  const s = ` ${String(text || '').toLowerCase()} `;
  if (s.trim().length < 4) return getSpeechLocale(fallback);

  const scores: Record<AppLanguage, number> = { pt: 0, en: 0, es: 0, fr: 0 };
  const addMatches = (lang: AppLanguage, regex: RegExp, weight = 1) => {
    const matches = s.match(regex);
    if (matches) scores[lang] += matches.length * weight;
  };

  // Portuguese markers
  addMatches('pt', /[ãõç]/g, 3);
  addMatches('pt', /\b(senhor|você|voce|não|nao|sim|obrigado|obrigada|estou|está|esta|aqui|com|para|uma|isso|tudo|bem|oi|olá|ola|agora|posso|ajudar|como|fazer|tocando|música|musica|pausado|bom dia|boa tarde|boa noite)\b/g, 2);

  // English markers
  addMatches('en', /\b(the|and|you|your|is|are|was|were|have|has|will|would|could|should|with|for|that|this|from|hello|hey|hi|thanks|thank|please|sure|here|can|help|playing|paused|what|how|yes|no|sorry|today)\b/g, 2);

  // Spanish markers
  addMatches('es', /[ñ¿¡]/g, 3);
  addMatches('es', /\b(hola|gracias|usted|señor|senor|está|esta|estoy|estás|para|con|una|pero|porque|todo|bien|buenos|días|dias|tardes|noches|puedo|ayudar|qué|que|cómo|como|sí|si|reproduciendo|música|musica|pausada|ahora)\b/g, 2);

  // French markers
  addMatches('fr', /[œêèéàùçôîû]/g, 1.5);
  addMatches('fr', /\b(bonjour|salut|merci|monsieur|vous|je|suis|est|sont|avec|pour|dans|une|des|les|pas|oui|non|comment|puis|aider|très|tres|bien|c'est|j'ai|écoute|musique|en cours|pardon|désolé)\b/g, 2);

  let best: AppLanguage = fallback;
  let maxScore = scores[fallback];
  (['pt', 'en', 'es', 'fr'] as AppLanguage[]).forEach((lang) => {
    if (scores[lang] > maxScore + 0.5) {
      maxScore = scores[lang];
      best = lang;
    }
  });
  return getSpeechLocale(best);
}

/**
 * Returns true for short greetings / trivial chitchat ("oi", "hello", "hola", "salut", "ok", "tudo bem?")
 * so they go STRAIGHT to the selected model with zero screen capture, zero tools, and zero step box.
 */
export function isTrivialChatMessage(raw: string): boolean {
  const clean = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[!?.,;:…"'()[\]]+/g, '')
    .replace(/\s+/g, ' ');
  if (!clean || clean.length > 36) return false;

  // Never treat action, music, search, or code requests as trivial
  if (
    /(abr|fech|toc|play|paus|prox|próxim|anter|volum|mut|repet|deslig|reinici|bloque|powershell|cmd|command|comando|pesquis|busc|google|not[íi]cia|clima|tempo|d[óo]lar|bitcoin|tela|screen|print|foto|imagem|arquivo|c[óo]digo|code|script|spotify|youtube|site|http|www\.)/i.test(
      clean
    )
  ) {
    return false;
  }

  return /^(oi+|ol[aá]+|e\s*a[ií]|opa+|fala|salve|eae|tudo\s+bem|td\s+bem|tudo\s+certo|como\s+vai|bom\s+dia|boa\s+tarde|boa\s+noite|obrigad[oa]+|valeu+|vlw|blz|beleza|ok+|okay|sim|n[aã]o|show|top|perfeito|entendi|hi+|hello+|hey+|good\s+(morning|afternoon|evening)|how\s+are\s+you|thanks?|thank\s+you|yes|no|hola+|buenos\s+d[ií]as|buenas\s+(tardes|noches)|gracias|c[oó]mo\s+est[aá]s|que\s+tal|bonjour+|salut+|bonsoir+|merci+|comment\s+(allez-vous|ça\s+va|ca\s+va)|oui|non|test|teste)(\s+(senhor|vortex|cara|mano|bot|ai|ia|sir|friend|amigo))?$/i.test(
    clean
  );
}

export interface Translations {
  // Common
  cancel: string;
  confirm: string;
  close: string;
  stop: string;
  retry: string;
  copy: string;
  copied: string;
  listen: string;
  stopVoice: string;
  clear: string;
  remove: string;
  verify: string;
  verifyAndSave: string;
  active: string;
  selected: string;
  use: string;
  locked: string;
  enabled: string;
  enable: string;
  disabled: string;
  save: string;
  userLabel: string;
  withVision: string;
  noVision: string;
  liveScreenShort: string;
  // Sidebar
  newChat: string;
  conversations: string;
  noConversations: string;
  deleteConversation: string;
  callAi: string;
  actionHistory: string;
  cursors: string;
  downloadExtension: string;
  adminPanel: string;
  settings: string;
  signOut: string;
  openMenu: string;
  closeMenu: string;
  // Header
  actionsBtn: string;
  panel: string;
  panelActive: string;
  callBtn: string;
  searchingStatus: string;
  playingStatus: string;
  extOff: string;
  extConnected: string;
  extReload: string;
  // Empty state
  welcomeTitle: string;
  welcomeSubtitle: string;
  quickSuggestions: string[];
  // Composer
  placeholderDefault: string;
  placeholderLiveScreen: string;
  placeholderListening: string;
  attachTooltip: string;
  screenLockedTooltip: string;
  screenActiveTooltip: string;
  screenEnableTooltip: string;
  micTooltip: string;
  micStopTooltip: string;
  stopTooltip: string;
  sendLabel: string;
  // Message status
  stepsDone: string;
  searchedWeb: (n: number) => string;
  thinking: string;
  interrupted: string;
  timeoutError: string;
  cannotReplyPrefix: string;
  actionStatuses: Record<string, string>;
  reviewBtn: string;
  // Voice call modal
  callTitle: string;
  backToChat: string;
  seeingScreen: string;
  voiceBrowser: string;
  statusMicMuted: string;
  statusTranscribing: string;
  statusThinkingFast: string;
  statusAiMutedSpeaking: string;
  statusAiSpeaking: string;
  statusListeningUser: string;
  statusReadySpeak: string;
  sphereInterrupt: string;
  sphereSendNow: string;
  sphereWait: string;
  sphereListening: string;
  sphereAria: string;
  muteMic: string;
  micMuted: string;
  muteAi: string;
  aiMuted: string;
  endCall: string;
  callStateListening: string;
  callStateThinking: string;
  callStateSpeaking: string;
  callStateReconnecting: string;
  statusReconnecting: string;
  callLiveTag: string;
  callFallbackTag: string;
  callTextReplyLabel: string;
  // Audio recorder bar
  recOpening: string;
  recTranscribing: string;
  recRecording: string;
  recSend: string;
  recTooShort: string;
  recFailed: string;
  recAria: string;
  // Floating panel
  fpDrag: string;
  fpClose: string;
  fpCancel: string;
  fpLiveActive: string;
  fpTranscribing: string;
  fpRecording: string;
  fpListening: string;
  fpThinking: string;
  fpSpeaking: string;
  fpNoVision: string;
  fpScreenOn: string;
  fpScreenOff: string;
  // Settings modal
  settingsTitle: string;
  settingsSavedNote: string;
  settingsCloseAria: string;
  tabFree: string;
  tabPaid: string;
  tabVoice: string;
  tabCursors: string;
  tabSystem: string;
  tabExtension: string;
  tabWindows: string;
  tabAdmin: string;
  freeDesktopVerified: string;
  freeDesktopLocked: string;
  freeWebHeader: string;
  aiStudioSectionTitle: string;
  aiStudioCardName: string;
  aiStudioCardDescDesktop: string;
  aiStudioCardDescWeb: string;
  openRouterSection: string;
  keyValid: string;
  keyValidSafeStorage: string;
  keySavedFirebase: string;
  keyUnlockedDesktop: string;
  keyUnlockedWeb: string;
  keyPasteFirst: string;
  keyRemovedSafe: string;
  keyRemovedAccount: string;
  chooseModelLabel: (n: number) => string;
  localVoice: string;
  testVoice: string;
  speaking: string;
  langSectionTitle: string;
  langSectionDesc: string;
  langAiNote: string;
  floatingTitle: string;
  floatingDesc: string;
  positionTop: string;
  positionCenter: string;
  bgTitle: string;
  bgDesc: string;
  passwordTitle: string;
  passwordEmailLink: string;
  sending: string;
  passwordCurrent: string;
  passwordNew: string;
  passwordConfirm: string;
  passwordUpdateBtn: string;
  permissionsTitle: string;
  permissionsEmpty: string;
  permissionsNote: string;
  revoke: string;
  musicPlatformTitle: string;
  musicPlatformDesc: string;
  extCheckNow: string;
  extDownloadZip: string;
  extDisconnectedLabel: string;
  extConnectedLabel: string;
  extReloadLabel: string;
  extStepsTitle: string;
  windowsTitle: string;
  cursorWinTitle: string;
  cursorWinDesc: string;
  cursorWinOn: string;
  cursorWinOff: string;
  cursorRestore: string;
  // History modal
  historyTitle: string;
  historySubtitleDesktop: string;
  historySubtitleWeb: string;
  historyAll: (n: number) => string;
  historySuccess: (n: number) => string;
  historyIssues: (n: number) => string;
  historyBlocked: (n: number) => string;
  historyEmpty: string;
  historyEmptyHint: string;
  historyOutput: string;
  historyError: string;
  historyExitCode: (code: number) => string;
  historyStatus: Record<string, string>;
  // Permission modal
  permShutdownTitle: string;
  permRestartTitle: string;
  permCommandTitle: string;
  permGenericTitle: string;
  permShutdownDesc: string;
  permRestartDesc: string;
  permCommandDesc: string;
  permExpiresIn: string;
  permCountdownNote: string;
  permRunNow: string;
  permAllowBtn: string;
  permAllowReadSession: string;
  permFolderLabel: string;
  permReasonLabel: string;
  permSourceLabel: string;
  permSizeLabel: string;
  permSignatureLabel: string;
  permAlwaysConfirmNote: string;
  devModelLabel: string;
  devReadOnlyActive: string;
  permAllowAlways: string;
  permAllowOnce: string;
  permDeny: string;
  // Provider badge
  providerFree: string;
  // Tabs & Dev workspace
  tabChatMode: string;
  tabDevMode: string;
  createProject: string;
  devWelcomeTitle: string;
  devWelcomeSubtitle: string;
  devQuickSuggestions: string[];
  devPlaceholder: string;
  devProjectTitle: string;
  devNoProjectTitle: string;
  devNoProjectDesc: string;
  devWebMemoryNote: string;
  devWebModalDesc: string;
  devProjectNameLabel: string;
  devFilesHeader: string;
  devModifiedShort: string;
  devChangeFolder: string;
  devEmptyFolder: string;
  devRefreshFiles: string;
  devDownloadZip: string;
  devSelectFileHint: string;
  devDiffTab: string;
  devCodeTab: string;
  devCreatedLabel: string;
  devEditedLabel: string;
  devDeletedLabel: string;
  devFilesChangedTitle: (n: number) => string;
  devToggleFilesPanel: string;
  devNoFolderBanner: string;
  // Dev code runner
  devRunButton: string;
  devInstallLibsButton: string;
  devConsoleTitle: string;
  devConsoleEmpty: string;
  devConsoleRunning: string;
  devConsoleSucceeded: (code: number) => string;
  devConsoleFailed: (code: number | null) => string;
  devConsoleStopped: string;
  devFixWithAi: string;
  devNoRunnableFiles: string;
  devDesktopOnlyRunNote: string;
  devConfirmRunTitle: string;
  devConfirmInstallTitle: string;
  devConfirmRunDesc: string;
  devConfirmRunFolder: string;
  devConfirmRunCommand: string;
  devConfirmRunAction: string;
  devInstallModalTitle: string;
  devInstallModalDesc: string;
  devInstallRuntimeLabel: string;
  devInstallPackagesLabel: string;
  devInstallPackagesPlaceholder: string;
  devInstallHintReq: string;
  devInstallHintPkg: string;
  devInstallReviewBtn: string;
  devInstallInvalidPkg: (list: string) => string;
  devMissingTitle: (runtime: string) => string;
  devMissingPythonSteps: string[];
  devMissingNodeSteps: string[];
  devMissingCheckAgain: string;
  devMissingDownloadLabel: string;
  devAutoFixPromptIntro: string;
  // Dev preview & project card
  devPreviewButton: string;
  devDownloadCodeZip: string;
  devFixButton: string;
  devPreviewIsolatedLabel: string;
  devPreviewDesktop: string;
  devPreviewMobile: string;
  devPreviewRebuild: string;
  devPreviewCompiling: string;
  devCompileErrorTitle: string;
  devProjectReadyLabel: string;
  devProjectErrorLabel: string;
  devProjectFilesCount: (n: number) => string;
  devProgressPlanning: string;
  devProgressWriting: string;
  devProgressCompiling: (attempt: number, max: number) => string;
  devProgressAutoFixing: (attempt: number, max: number) => string;
  devProgressDone: string;
  devProgressFailed: string;
  devStrongModelNote: string;
  devOpenInBrowser: string;
  devStopServer: string;
  devServerActive: (url: string) => string;
  devInstallNodeBtn: string;
  devConfirmPackagesBtn: string;
  devUnknownPackagesNotice: (pkgs: string) => string;
  devPreviewScreenshotsTab: string;
  devReviewScreenshotsLabel: string;
  devTemplateLabel: string;
  devUndoButton: string;
  devUndoSuccess: string;
  devStageQuestions: string;
  devStagePlan: string;
  devStageCode: string;
  devStageCompile: (attempt: number, max: number) => string;
  devStageTest: string;
  devStageReview: string;
  devTestButtonsBtn: string;
  devAuditOk: (buttons: number, links: number) => string;
  devAuditIssues: (count: number) => string;
  // Conversation menu
  convMenuAria: string;
  convPin: string;
  convUnpin: string;
  convRename: string;
  convDelete: string;
  convDeleteConfirmTitle: string;
  convDeleteConfirmDesc: string;
  convPinnedLabel: string;
}

const PT: Translations = {
  cancel: 'Cancelar',
  confirm: 'Confirmar',
  close: 'Fechar',
  stop: 'Parar',
  retry: 'Tentar de novo',
  copy: 'Copiar resposta',
  copied: 'Copiado',
  listen: 'Ouvir',
  stopVoice: 'Parar voz',
  clear: 'Limpar',
  remove: 'Remover',
  verify: 'Verificar',
  verifyAndSave: 'Verificar e salvar',
  active: 'Ativo',
  selected: 'Selecionado',
  use: 'Usar',
  locked: 'Bloqueado',
  enabled: 'Ativado',
  enable: 'Ativar',
  disabled: 'Desativado',
  save: 'Salvar',
  userLabel: 'Senhor',
  withVision: 'Com visão',
  noVision: 'Sem visão',
  liveScreenShort: 'Tela ao vivo',
  newChat: 'Nova conversa',
  conversations: 'Conversas',
  noConversations: 'Suas conversas aparecerão aqui.',
  deleteConversation: 'Apagar conversa',
  callAi: 'Ligar para a IA',
  actionHistory: 'Histórico de ações',
  cursors: 'Cursores',
  downloadExtension: 'Baixar extensão',
  adminPanel: 'Painel Admin',
  settings: 'Configurações',
  signOut: 'Sair da conta',
  openMenu: 'Abrir menu',
  closeMenu: 'Fechar menu',
  actionsBtn: 'Ações',
  panel: 'Painel',
  panelActive: 'Painel ativo',
  callBtn: 'Ligar',
  searchingStatus: 'Procurando...',
  playingStatus: 'Tocando',
  extOff: 'Extensão off',
  extConnected: 'Extensão',
  extReload: 'Recarregar',
  welcomeTitle: 'Às suas ordens, senhor.',
  welcomeSubtitle:
    'Envie arquivos, imagens, ative a câmera verde no painel flutuante para eu ver sua tela ao vivo, ou clique em Ligar para falar direto comigo.',
  quickSuggestions: [
    'Pesquise as últimas notícias de tecnologia de hoje',
    'Escreva um script PowerShell para limpar arquivos temporários',
    'Toque Daft Punk no Spotify',
    'Explique como otimizar uma API Node.js em produção',
  ],
  placeholderDefault: 'Digite sua mensagem para o Vortex Code...',
  placeholderLiveScreen: 'Tela ao vivo ativa — pergunte qualquer coisa sobre sua tela...',
  placeholderListening: 'Ouvindo o senhor... fale agora.',
  attachTooltip: 'Enviar arquivo ou imagem para análise',
  screenLockedTooltip: 'Bloqueado: selecione um modelo com visão',
  screenActiveTooltip: 'Tela ao vivo ativa (verde) — clique para parar',
  screenEnableTooltip: 'Ativar visão da tela ao vivo',
  micTooltip: 'Gravar áudio para transcrever',
  micStopTooltip: 'Parar ditado',
  stopTooltip: 'Parar resposta da IA ou ação em andamento',
  sendLabel: 'Enviar mensagem',
  stepsDone: 'Etapas concluídas',
  searchedWeb: (n) => `Pesquisou na web (${n} fontes)`,
  thinking: 'Pensando...',
  interrupted: 'Resposta interrompida, senhor.',
  timeoutError: 'Tempo limite de 15 segundos excedido sem resposta do modelo.',
  cannotReplyPrefix: 'Não consegui responder agora',
  actionStatuses: {
    pending: 'Aguardando confirmação',
    running: 'Executando...',
    executed: 'Executado',
    stopped: 'Parado',
    blocked: 'Bloqueado por segurança',
    denied: 'Cancelado',
    failed: 'Falhou',
    allowed_always: 'Autorizado',
    allowed_once: 'Autorizado',
  },
  reviewBtn: 'Revisar',
  callTitle: 'Ligação inteligente — Vortex Code',
  backToChat: 'Voltar ao chat',
  seeingScreen: 'Vendo tela ao vivo',
  voiceBrowser: 'Voz do navegador',
  statusMicMuted: 'Microfone mutado',
  statusTranscribing: 'Transcrevendo fala...',
  statusThinkingFast: 'Pensando rápido...',
  statusAiMutedSpeaking: 'IA respondendo (áudio mutado)',
  statusAiSpeaking: 'Vortex Code falando...',
  statusListeningUser: 'Ouvindo o senhor... envia assim que pausar',
  statusReadySpeak: 'Pronto — pode falar, senhor',
  sphereInterrupt: 'Toque p/ interromper',
  sphereSendNow: 'Toque p/ enviar agora',
  sphereWait: 'Aguarde...',
  sphereListening: 'Escutando',
  sphereAria: 'Esfera de voz reativa Vortex',
  muteMic: 'Mutar microfone',
  micMuted: 'Microfone mutado',
  muteAi: 'Mutar IA',
  aiMuted: 'IA mutada',
  endCall: 'Encerrar ligação',
  callStateListening: 'Ouvindo',
  callStateThinking: 'Pensando',
  callStateSpeaking: 'Falando',
  callStateReconnecting: 'Reconectando',
  statusReconnecting: 'Conexão caiu — reconectando...',
  callLiveTag: 'Gemini Live (tempo real)',
  callFallbackTag: 'Modo voz + texto',
  callTextReplyLabel: 'Resposta em texto',
  recOpening: 'Abrindo mic...',
  recTranscribing: 'Transcrevendo...',
  recRecording: 'Gravando',
  recSend: 'Enviar',
  recTooShort: 'Áudio muito curto. Fale um pouco mais perto do microfone.',
  recFailed: 'Não foi possível transcrever o áudio.',
  recAria: 'Gravador de áudio',
  fpDrag: 'Arraste para mover o painel flutuante',
  fpClose: 'Ocultar painel flutuante',
  fpCancel: 'Cancelar comando de voz',
  fpLiveActive: 'IA vendo sua tela ao vivo',
  fpTranscribing: 'Transcrevendo...',
  fpRecording: 'Ouvindo... clique para enviar',
  fpListening: 'Ouvindo',
  fpThinking: 'Pensando',
  fpSpeaking: 'Falando',
  fpNoVision: 'Bloqueado: o modelo selecionado não possui visão',
  fpScreenOn: 'Tela ao vivo ATIVA (verde) — clique para parar',
  fpScreenOff: 'Ativar visão da tela ao vivo para a IA',
  settingsTitle: 'Configurações',
  settingsSavedNote: 'Todas as configurações e chaves ficam salvas na sua conta.',
  settingsCloseAria: 'Fechar configurações',
  tabFree: 'Modelos gratuitos',
  tabPaid: 'Modelos pagos',
  tabVoice: 'Voz',
  tabCursors: 'Cursores (15)',
  tabSystem: 'Sistema & Painel',
  tabExtension: 'Extensão',
  tabWindows: 'Build Windows',
  tabAdmin: 'Admin',
  freeDesktopVerified: 'Chave válida — escolha entre Gemini Flash e Gemini Flash Lite',
  freeDesktopLocked:
    'Valide sua chave do Google AI Studio abaixo para liberar Gemini Flash e Gemini Flash Lite',
  freeWebHeader: 'Modelos gratuitos prontos para usar agora (otimizados para resposta rápida)',
  aiStudioSectionTitle: 'Chave gratuita Google AI Studio (para os 2 modelos Gemini de IA acima)',
  aiStudioCardName: 'Google AI Studio (Modelos Gemini)',
  aiStudioCardDescDesktop:
    'Cole sua chave do Google AI Studio e clique em Verificar. Ela é salva criptografada no seu PC com safeStorage e usada no Gemini Flash e no Gemini Flash Lite.',
  aiStudioCardDescWeb:
    'Pegue sua chave gratuita no AI Studio e cole aqui para ativar os modelos Gemini Flash e Gemini Flash Lite.',
  openRouterSection: 'Chave opcional OpenRouter (modelos :free da comunidade)',
  keyValid: 'Chave válida',
  keyValidSafeStorage: '· Chave válida (safeStorage)',
  keySavedFirebase: '· salva na sua conta Firebase',
  keyUnlockedDesktop:
    'Chave válida e protegida com safeStorage. Gemini Flash e Gemini Flash Lite estão liberados acima.',
  keyUnlockedWeb: 'Chave válida. Gemini Flash e Gemini Flash Lite estão liberados acima.',
  keyPasteFirst: 'Cole sua chave de API antes de verificar.',
  keyRemovedSafe: 'Chave removida do armazenamento seguro.',
  keyRemovedAccount: 'Chave removida da conta.',
  chooseModelLabel: (n) => `Escolha o modelo (${n} disponíveis nessa chave)`,
  localVoice: 'Voz local',
  testVoice: 'Testar voz',
  speaking: 'Falando...',
  langSectionTitle: 'Idioma da interface',
  langSectionDesc: 'Escolha o idioma dos menus, botões e mensagens do Vortex Code.',
  langAiNote: 'A IA e a transcrição de voz respondem automaticamente no idioma em que você falar ou escrever.',
  floatingTitle: 'Painel flutuante (Microfone + Tela ao Vivo)',
  floatingDesc:
    'Quando o modelo tem visão, clicar na câmera deixa ela VERDE e a IA passa a enxergar sua tela ao vivo. Modelos sem visão bloqueiam a câmera automaticamente.',
  positionTop: 'Posicionar no topo',
  positionCenter: 'Posicionar no meio',
  bgTitle: 'Rodar em segundo plano (Windows)',
  bgDesc:
    'Ao fechar a janela no aplicativo (.exe), o Vortex Code continua ativo na bandeja do sistema com atalho global Ctrl+Shift+V.',
  passwordTitle: 'Trocar senha da conta',
  passwordEmailLink: 'Prefiro receber link por e-mail',
  sending: 'Enviando...',
  passwordCurrent: 'Senha atual',
  passwordNew: 'Nova senha',
  passwordConfirm: 'Confirmar nova senha',
  passwordUpdateBtn: 'Atualizar senha',
  permissionsTitle: 'Permissões permanentes ("Permitir para sempre")',
  permissionsEmpty: 'Nenhuma permissão permanente salva ainda.',
  permissionsNote: 'Não pergunta novamente até você revogar',
  revoke: 'Revogar',
  musicPlatformTitle: 'Plataforma de música padrão',
  musicPlatformDesc:
    'Por padrão o Vortex sempre pergunta onde tocar (Spotify, YouTube, YouTube Music, Deezer ou SoundCloud) e nunca troca de plataforma sem sua autorização.',
  extCheckNow: 'Verificar agora',
  extDownloadZip: 'Baixar',
  extDisconnectedLabel: 'Desconectada',
  extConnectedLabel: 'Conectada',
  extReloadLabel: 'Atualize para',
  extStepsTitle: 'Como instalar ou atualizar no Opera GX, Chrome, Edge ou Brave',
  windowsTitle: 'Compilação automática Windows (.exe) no GitHub',
  cursorWinTitle: 'Aplicar cursor no Windows também',
  cursorWinDesc:
    'Quando ativado no aplicativo desktop (.exe), o cursor escolhido é salvo permanentemente no seu Windows até você trocar ou restaurar o padrão.',
  cursorWinOn: 'Ativo no PC também',
  cursorWinOff: 'Usar no meu PC também',
  cursorRestore: 'Restaurar padrão',
  historyTitle: 'Histórico de ações no PC',
  historySubtitleDesktop: 'Registro local do executor desktop (apps, tela, energia e PowerShell).',
  historySubtitleWeb: 'As ações no PC só executam na versão desktop Windows (.exe).',
  historyAll: (n) => `Todas (${n})`,
  historySuccess: (n) => `Sucesso (${n})`,
  historyIssues: (n) => `Erros / Paradas (${n})`,
  historyBlocked: (n) => `Bloqueadas (${n})`,
  historyEmpty: 'Nenhuma ação registrada neste filtro.',
  historyEmptyHint:
    'Peça para o Vortex abrir um app, bloquear a tela ou executar um comando PowerShell na versão desktop Windows.',
  historyOutput: 'Saída',
  historyError: 'Erro',
  historyExitCode: (code) => `· saída ${code}`,
  historyStatus: {
    pending_confirm: 'Aguardando confirmação',
    running: 'Executando',
    success: 'Sucesso',
    error: 'Erro',
    cancelled: 'Cancelada',
    stopped: 'Parada',
    blocked: 'Bloqueada',
  },
  permShutdownTitle: 'Confirmar desligamento do PC',
  permRestartTitle: 'Confirmar reinicialização do PC',
  permCommandTitle: 'Confirmar comando PowerShell',
  permGenericTitle: 'Solicitação de permissão',
  permShutdownDesc: 'O computador só será desligado se você clicar em Confirmar.',
  permRestartDesc: 'O computador só será reiniciado se você clicar em Confirmar.',
  permCommandDesc: 'Revise o comando exato antes de executar no seu Windows.',
  permExpiresIn: 'Confirmação expira em',
  permCountdownNote:
    'Sem clique em Confirmar, a ação será cancelada automaticamente ao final dos 30 segundos.',
  permRunNow: 'Executar comando agora',
  permAllowBtn: 'Permitir',
  permAllowReadSession: 'Permitir leitura nesta sessão',
  permFolderLabel: 'Pasta',
  permReasonLabel: 'Motivo',
  permSourceLabel: 'Origem',
  permSizeLabel: 'Tamanho',
  permSignatureLabel: 'Assinatura digital',
  permAlwaysConfirmNote:
    'Apagar, instalar, baixar, alterar registro ou usar admin sempre pedem confirmação.',
  devModelLabel: 'Modelo Dev',
  devReadOnlyActive: 'Leitura liberada na sessão',
  permAllowAlways: 'Permitir para sempre',
  permAllowOnce: 'Permitir só para agora',
  permDeny: 'Negar',
  providerFree: 'Gratuito',
  tabChatMode: 'Chat',
  tabDevMode: 'Dev',
  createProject: 'Criar projeto',
  devWelcomeTitle: 'Modo Dev — Vortex Code',
  devWelcomeSubtitle:
    'Focado só em programação. Escolha uma pasta no PC para a IA criar e editar arquivos com segurança e baixar em ZIP.',
  devQuickSuggestions: [
    'Quero criar um site para o meu negócio',
    'Crie um jogo da cobrinha em HTML, CSS e JS em um único arquivo',
    'Monte uma landing page escura com hero, recursos e contato',
    'Crie uma API REST simples em Node.js + Express',
  ],
  devPlaceholder: 'Descreva o projeto ou a alteração de código...',
  devProjectTitle: 'Projeto',
  devNoProjectTitle: 'Nenhuma pasta aberta',
  devNoProjectDesc:
    'Escolha uma pasta no PC para a IA criar e editar arquivos apenas dentro dela.',
  devWebMemoryNote: 'Projeto no navegador (exporte em ZIP)',
  devWebModalDesc:
    'Dê um nome para o projeto. Na versão desktop (.exe), você escolhe diretamente a pasta no Windows.',
  devProjectNameLabel: 'Nome da pasta do projeto',
  devFilesHeader: 'Arquivos',
  devModifiedShort: 'alterados',
  devChangeFolder: 'Trocar pasta',
  devEmptyFolder: 'Pasta vazia. Peça para a IA criar os primeiros arquivos.',
  devRefreshFiles: 'Atualizar arquivos',
  devDownloadZip: 'Baixar ZIP',
  devSelectFileHint: 'Clique em um arquivo acima para ver o código ou o que mudou.',
  devDiffTab: 'Alterações',
  devCodeTab: 'Código',
  devCreatedLabel: 'Criado',
  devEditedLabel: 'Editado',
  devDeletedLabel: 'Excluído',
  devFilesChangedTitle: (n) => `${n} ${n === 1 ? 'arquivo alterado' : 'arquivos alterados'}`,
  devToggleFilesPanel: 'Arquivos',
  devNoFolderBanner: 'Nenhuma pasta selecionada — os arquivos serão gerados ao escolher um projeto.',
  devRunButton: 'Executar',
  devInstallLibsButton: 'Instalar libs',
  devConsoleTitle: 'Console',
  devConsoleEmpty: 'A saída e os erros do Python ou Node aparecerão aqui.',
  devConsoleRunning: 'Executando...',
  devConsoleSucceeded: (code) => `Concluído (código ${code})`,
  devConsoleFailed: (code) => `Erro${code !== null ? ` (código ${code})` : ''}`,
  devConsoleStopped: 'Interrompido',
  devFixWithAi: 'Corrigir com IA',
  devNoRunnableFiles: 'Sem arquivo .py ou .js',
  devDesktopOnlyRunNote: 'Para executar Python e Node direto na pasta do projeto, use o app Windows (.exe).',
  devConfirmRunTitle: 'Confirmar execução',
  devConfirmInstallTitle: 'Confirmar instalação de bibliotecas',
  devConfirmRunDesc: 'Revise o comando exato antes de rodar. Ele será executado somente dentro da pasta do projeto.',
  devConfirmRunFolder: 'Pasta do projeto',
  devConfirmRunCommand: 'Comando',
  devConfirmRunAction: 'Confirmar e executar',
  devInstallModalTitle: 'Instalar bibliotecas',
  devInstallModalDesc: 'Informe os pacotes desejados ou deixe vazio para usar requirements.txt / package.json. Você verá o comando antes de confirmar.',
  devInstallRuntimeLabel: 'Ambiente',
  devInstallPackagesLabel: 'Pacotes (separados por espaço ou vírgula)',
  devInstallPackagesPlaceholder: 'Ex.: requests pandas  ou  express cors',
  devInstallHintReq: 'Vazio: instala de requirements.txt',
  devInstallHintPkg: 'Vazio: instala de package.json',
  devInstallReviewBtn: 'Revisar comando',
  devInstallInvalidPkg: (list) => `Nome de pacote inválido: ${list}`,
  devMissingTitle: (runtime) => `${runtime} não está instalado`,
  devMissingPythonSteps: [
    'Baixe o instalador oficial do Python 3 em python.org/downloads.',
    'Na primeira tela do instalador, marque "Add python.exe to PATH".',
    'Conclua a instalação e feche/reabra o Vortex Code.',
    'Clique em "Verificar novamente" abaixo.',
  ],
  devMissingNodeSteps: [
    'Baixe a versão LTS oficial do Node.js em nodejs.org.',
    'Execute o instalador mantendo a opção de adicionar ao PATH (npm vem incluso).',
    'Conclua a instalação e feche/reabra o Vortex Code.',
    'Clique em "Verificar novamente" abaixo.',
  ],
  devMissingCheckAgain: 'Verificar novamente',
  devMissingDownloadLabel: 'Abrir site oficial',
  devAutoFixPromptIntro: 'O código terminou com erro. Analise a saída abaixo, explique a causa de forma simples e corrija o arquivo necessário:',
  devPreviewButton: 'Visualizar',
  devDownloadCodeZip: 'Baixar código (ZIP)',
  devFixButton: 'Corrigir',
  devPreviewIsolatedLabel: 'Visualização isolada (sem acesso ao PC)',
  devPreviewDesktop: 'Computador',
  devPreviewMobile: 'Celular',
  devPreviewRebuild: 'Recompilar',
  devPreviewCompiling: 'Compilando site dentro do app...',
  devCompileErrorTitle: 'Não foi possível compilar o site',
  devProjectReadyLabel: 'Pronto para visualizar',
  devProjectErrorLabel: 'Erro na compilação',
  devProjectFilesCount: (n) => `${n} ${n === 1 ? 'arquivo' : 'arquivos'}`,
  devProgressPlanning: 'Analisando e planejando',
  devProgressWriting: 'Criando arquivos do projeto',
  devProgressCompiling: (a, m) => `Compilando e revisando (${a}/${m})`,
  devProgressAutoFixing: (a, m) => `Corrigindo erro automaticamente (${a}/${m})`,
  devProgressDone: 'Projeto pronto',
  devProgressFailed: 'Compilação falhou',
  devStrongModelNote: 'Modelo mais forte ativo',
  devOpenInBrowser: 'Abrir no navegador',
  devStopServer: 'Parar servidor',
  devServerActive: (url) => `Servidor local ativo em ${url}`,
  devInstallNodeBtn: 'Instalar Node.js (LTS)',
  devConfirmPackagesBtn: 'Confirmar e instalar pacotes',
  devUnknownPackagesNotice: (pkgs) => `Pacotes adicionais fora da lista padrão: ${pkgs}. Confirme para instalar.`,
  devPreviewScreenshotsTab: 'Capturas',
  devReviewScreenshotsLabel: 'Revisão visual (Computador e Celular)',
  devTemplateLabel: 'Base pronta',
  devUndoButton: 'Desfazer',
  devUndoSuccess: 'Última alteração desfeita com sucesso.',
  devStageQuestions: 'Perguntas',
  devStagePlan: 'Plano',
  devStageCode: 'Código',
  devStageCompile: (a, m) => `Compilação (${a}/${m})`,
  devStageTest: 'Teste de botões e links',
  devStageReview: 'Revisão visual (PC e celular)',
  devTestButtonsBtn: 'Testar botões e links',
  devAuditOk: (b, l) => `${b} botões e ${l} links testados sem erros`,
  devAuditIssues: (n) => `${n} ${n === 1 ? 'problema encontrado' : 'problemas encontrados'}`,
  convMenuAria: 'Opções da conversa',
  convPin: 'Fixar',
  convUnpin: 'Desafixar',
  convRename: 'Renomear',
  convDelete: 'Excluir',
  convDeleteConfirmTitle: 'Excluir conversa?',
  convDeleteConfirmDesc: 'Esta ação removerá permanentemente a conversa',
  convPinnedLabel: 'Fixadas',
};

const EN: Translations = {
  cancel: 'Cancel',
  confirm: 'Confirm',
  close: 'Close',
  stop: 'Stop',
  retry: 'Try again',
  copy: 'Copy reply',
  copied: 'Copied',
  listen: 'Listen',
  stopVoice: 'Stop voice',
  clear: 'Clear',
  remove: 'Remove',
  verify: 'Verify',
  verifyAndSave: 'Verify and save',
  active: 'Active',
  selected: 'Selected',
  use: 'Use',
  locked: 'Locked',
  enabled: 'Enabled',
  enable: 'Enable',
  disabled: 'Disabled',
  save: 'Save',
  userLabel: 'You',
  withVision: 'Vision',
  noVision: 'Text only',
  liveScreenShort: 'Live screen',
  newChat: 'New chat',
  conversations: 'Conversations',
  noConversations: 'Your conversations will appear here.',
  deleteConversation: 'Delete conversation',
  callAi: 'Call AI',
  actionHistory: 'Action history',
  cursors: 'Cursors',
  downloadExtension: 'Get extension',
  adminPanel: 'Admin Panel',
  settings: 'Settings',
  signOut: 'Sign out',
  openMenu: 'Open menu',
  closeMenu: 'Close menu',
  actionsBtn: 'Actions',
  panel: 'Panel',
  panelActive: 'Panel active',
  callBtn: 'Call',
  searchingStatus: 'Searching...',
  playingStatus: 'Playing',
  extOff: 'Extension off',
  extConnected: 'Extension',
  extReload: 'Reload',
  welcomeTitle: 'Ready when you are.',
  welcomeSubtitle:
    'Send files or images, turn on the green camera in the floating panel to share your live screen, or click Call to talk directly.',
  quickSuggestions: [
    'Search the latest tech news today',
    'Write a PowerShell script to clean temporary files',
    'Play Daft Punk on Spotify',
    'Explain how to optimize a Node.js API in production',
  ],
  placeholderDefault: 'Message Vortex Code...',
  placeholderLiveScreen: 'Live screen active — ask anything about your screen...',
  placeholderListening: 'Listening... speak now.',
  attachTooltip: 'Attach file or image for analysis',
  screenLockedTooltip: 'Locked: select a vision-capable model',
  screenActiveTooltip: 'Live screen active (green) — click to stop',
  screenEnableTooltip: 'Enable live screen vision',
  micTooltip: 'Record audio to transcribe',
  micStopTooltip: 'Stop dictation',
  stopTooltip: 'Stop AI response or running action',
  sendLabel: 'Send message',
  stepsDone: 'Steps completed',
  searchedWeb: (n) => `Searched the web (${n} sources)`,
  thinking: 'Thinking...',
  interrupted: 'Response stopped.',
  timeoutError: 'Request timed out after 15 seconds with no response from the model.',
  cannotReplyPrefix: 'Could not reply right now',
  actionStatuses: {
    pending: 'Waiting for confirmation',
    running: 'Running...',
    executed: 'Executed',
    stopped: 'Stopped',
    blocked: 'Blocked for safety',
    denied: 'Cancelled',
    failed: 'Failed',
    allowed_always: 'Allowed',
    allowed_once: 'Allowed',
  },
  reviewBtn: 'Review',
  callTitle: 'Voice Call — Vortex Code',
  backToChat: 'Back to chat',
  seeingScreen: 'Seeing live screen',
  voiceBrowser: 'Browser voice',
  statusMicMuted: 'Microphone muted',
  statusTranscribing: 'Transcribing speech...',
  statusThinkingFast: 'Thinking...',
  statusAiMutedSpeaking: 'AI replying (audio muted)',
  statusAiSpeaking: 'Vortex Code speaking...',
  statusListeningUser: 'Listening... sends automatically on pause',
  statusReadySpeak: 'Ready — go ahead and speak',
  sphereInterrupt: 'Tap to interrupt',
  sphereSendNow: 'Tap to send now',
  sphereWait: 'Please wait...',
  sphereListening: 'Listening',
  sphereAria: 'Vortex reactive voice sphere',
  muteMic: 'Mute mic',
  micMuted: 'Mic muted',
  muteAi: 'Mute AI',
  aiMuted: 'AI muted',
  endCall: 'End call',
  callStateListening: 'Listening',
  callStateThinking: 'Thinking',
  callStateSpeaking: 'Speaking',
  callStateReconnecting: 'Reconnecting',
  statusReconnecting: 'Connection dropped — reconnecting...',
  callLiveTag: 'Gemini Live (real-time)',
  callFallbackTag: 'Voice + text mode',
  callTextReplyLabel: 'Text reply',
  recOpening: 'Opening mic...',
  recTranscribing: 'Transcribing...',
  recRecording: 'Recording',
  recSend: 'Send',
  recTooShort: 'Audio is too short. Speak a bit closer to the mic.',
  recFailed: 'Could not transcribe audio.',
  recAria: 'Audio recorder',
  fpDrag: 'Drag to move floating panel',
  fpClose: 'Hide floating panel',
  fpCancel: 'Cancel voice request',
  fpLiveActive: 'AI seeing your live screen',
  fpTranscribing: 'Transcribing...',
  fpRecording: 'Listening... click to send',
  fpListening: 'Listening',
  fpThinking: 'Thinking',
  fpSpeaking: 'Speaking',
  fpNoVision: 'Locked: selected model does not support vision',
  fpScreenOn: 'Live screen ON (green) — click to stop',
  fpScreenOff: 'Enable live screen vision for AI',
  settingsTitle: 'Settings',
  settingsSavedNote: 'All settings and keys are saved in your account.',
  settingsCloseAria: 'Close settings',
  tabFree: 'Free models',
  tabPaid: 'Paid models',
  tabVoice: 'Voice',
  tabCursors: 'Cursors (15)',
  tabSystem: 'System & Panel',
  tabExtension: 'Extension',
  tabWindows: 'Windows Build',
  tabAdmin: 'Admin',
  freeDesktopVerified: 'Valid key — choose between Gemini Flash and Gemini Flash Lite',
  freeDesktopLocked:
    'Verify your Google AI Studio key below to unlock Gemini Flash and Gemini Flash Lite',
  freeWebHeader: 'Free models ready to use right now (optimized for speed)',
  aiStudioSectionTitle: 'Free Google AI Studio key (for the 2 Gemini AI models above)',
  aiStudioCardName: 'Google AI Studio (Gemini Models)',
  aiStudioCardDescDesktop:
    'Paste your Google AI Studio key and click Verify. It is encrypted locally with safeStorage and used for Gemini Flash and Gemini Flash Lite.',
  aiStudioCardDescWeb:
    'Get your free key from AI Studio and paste it here to enable Gemini Flash and Gemini Flash Lite.',
  openRouterSection: 'Optional OpenRouter key (community :free models)',
  keyValid: 'Valid key',
  keyValidSafeStorage: '· Valid key (safeStorage)',
  keySavedFirebase: '· saved to your Firebase account',
  keyUnlockedDesktop:
    'Key valid and encrypted with safeStorage. Gemini Flash and Gemini Flash Lite are unlocked above.',
  keyUnlockedWeb: 'Valid key. Gemini Flash and Gemini Flash Lite are unlocked above.',
  keyPasteFirst: 'Paste your API key before verifying.',
  keyRemovedSafe: 'Key removed from secure storage.',
  keyRemovedAccount: 'Key removed from account.',
  chooseModelLabel: (n) => `Choose model (${n} available on this key)`,
  localVoice: 'Local voice',
  testVoice: 'Test voice',
  speaking: 'Speaking...',
  langSectionTitle: 'Interface language',
  langSectionDesc: 'Choose the language for Vortex Code menus, buttons, and labels.',
  langAiNote: 'The AI and voice transcription automatically respond in the language you speak or write.',
  floatingTitle: 'Floating panel (Mic + Live Screen)',
  floatingDesc:
    'When the active model supports vision, clicking the camera turns it GREEN and shares your screen live. Text-only models lock it automatically.',
  positionTop: 'Snap to top',
  positionCenter: 'Snap to center',
  bgTitle: 'Run in background (Windows)',
  bgDesc:
    'Closing the window in the desktop app keeps Vortex Code running in the system tray with shortcut Ctrl+Shift+V.',
  passwordTitle: 'Change account password',
  passwordEmailLink: 'Send reset link by email instead',
  sending: 'Sending...',
  passwordCurrent: 'Current password',
  passwordNew: 'New password',
  passwordConfirm: 'Confirm new password',
  passwordUpdateBtn: 'Update password',
  permissionsTitle: 'Permanent permissions ("Always allow")',
  permissionsEmpty: 'No permanent permissions saved yet.',
  permissionsNote: 'Will not ask again until revoked',
  revoke: 'Revoke',
  musicPlatformTitle: 'Default music platform',
  musicPlatformDesc:
    'By default Vortex always asks where to play (Spotify, YouTube, YouTube Music, Deezer or SoundCloud) and never switches platforms without your authorization.',
  extCheckNow: 'Check now',
  extDownloadZip: 'Download',
  extDisconnectedLabel: 'Disconnected',
  extConnectedLabel: 'Connected',
  extReloadLabel: 'Update to',
  extStepsTitle: 'How to install or update in Opera GX, Chrome, Edge, or Brave',
  windowsTitle: 'Automatic Windows (.exe) build on GitHub',
  cursorWinTitle: 'Apply cursor to Windows too',
  cursorWinDesc:
    'When enabled in the desktop app (.exe), the selected cursor persists on Windows until changed or restored.',
  cursorWinOn: 'Active on Windows',
  cursorWinOff: 'Use on Windows too',
  cursorRestore: 'Restore default',
  historyTitle: 'PC Action History',
  historySubtitleDesktop: 'Local desktop executor log (apps, lock screen, power, PowerShell).',
  historySubtitleWeb: 'PC actions only run in the Windows desktop app (.exe).',
  historyAll: (n) => `All (${n})`,
  historySuccess: (n) => `Success (${n})`,
  historyIssues: (n) => `Errors / Stopped (${n})`,
  historyBlocked: (n) => `Blocked (${n})`,
  historyEmpty: 'No actions recorded for this filter.',
  historyEmptyHint:
    'Ask Vortex to open an app, lock the screen, or run a PowerShell command on Windows desktop.',
  historyOutput: 'Output',
  historyError: 'Error',
  historyExitCode: (code) => `· exit ${code}`,
  historyStatus: {
    pending_confirm: 'Pending',
    running: 'Running',
    success: 'Success',
    error: 'Error',
    cancelled: 'Cancelled',
    stopped: 'Stopped',
    blocked: 'Blocked',
  },
  permShutdownTitle: 'Confirm PC shutdown',
  permRestartTitle: 'Confirm PC restart',
  permCommandTitle: 'Confirm PowerShell command',
  permGenericTitle: 'Permission request',
  permShutdownDesc: 'Your computer will only shut down if you click Confirm.',
  permRestartDesc: 'Your computer will only restart if you click Confirm.',
  permCommandDesc: 'Review the exact command before running on Windows.',
  permExpiresIn: 'Confirmation expires in',
  permCountdownNote:
    'Without clicking Confirm, this action is automatically cancelled after 30 seconds.',
  permRunNow: 'Run command now',
  permAllowBtn: 'Allow',
  permAllowReadSession: 'Allow read-only this session',
  permFolderLabel: 'Folder',
  permReasonLabel: 'Reason',
  permSourceLabel: 'Source',
  permSizeLabel: 'Size',
  permSignatureLabel: 'Digital signature',
  permAlwaysConfirmNote:
    'Delete, install, download, registry, and admin commands always ask for confirmation.',
  devModelLabel: 'Dev model',
  devReadOnlyActive: 'Read-only allowed this session',
  permAllowAlways: 'Always allow',
  permAllowOnce: 'Allow once',
  permDeny: 'Deny',
  providerFree: 'Free',
  tabChatMode: 'Chat',
  tabDevMode: 'Dev',
  createProject: 'Create project',
  devWelcomeTitle: 'Dev Mode — Vortex Code',
  devWelcomeSubtitle:
    'Coding only. Pick a folder on your PC so the AI can safely create and edit files and export as ZIP.',
  devQuickSuggestions: [
    'I want to build a website for my business',
    'Create a Snake game in a single HTML, CSS and JS file',
    'Build a dark landing page with hero, features and contact',
    'Create a simple REST API in Node.js + Express',
  ],
  devPlaceholder: 'Describe the project or code change...',
  devProjectTitle: 'Project',
  devNoProjectTitle: 'No folder open',
  devNoProjectDesc:
    'Pick a folder on your PC so the AI creates and edits files strictly inside it.',
  devWebMemoryNote: 'Browser workspace (export as ZIP)',
  devWebModalDesc:
    'Name your project. In the desktop app (.exe), you pick a real folder on Windows.',
  devProjectNameLabel: 'Project folder name',
  devFilesHeader: 'Files',
  devModifiedShort: 'changed',
  devChangeFolder: 'Change folder',
  devEmptyFolder: 'Empty folder. Ask the AI to create the first files.',
  devRefreshFiles: 'Refresh files',
  devDownloadZip: 'Download ZIP',
  devSelectFileHint: 'Click a file above to inspect its code or diff.',
  devDiffTab: 'Changes',
  devCodeTab: 'Code',
  devCreatedLabel: 'Created',
  devEditedLabel: 'Edited',
  devDeletedLabel: 'Deleted',
  devFilesChangedTitle: (n) => `${n} ${n === 1 ? 'file changed' : 'files changed'}`,
  devToggleFilesPanel: 'Files',
  devNoFolderBanner: 'No project folder selected — choose a project to save files.',
  devRunButton: 'Run',
  devInstallLibsButton: 'Install libs',
  devConsoleTitle: 'Console',
  devConsoleEmpty: 'Python or Node output and errors will appear here.',
  devConsoleRunning: 'Running...',
  devConsoleSucceeded: (code) => `Finished (code ${code})`,
  devConsoleFailed: (code) => `Error${code !== null ? ` (code ${code})` : ''}`,
  devConsoleStopped: 'Stopped',
  devFixWithAi: 'Fix with AI',
  devNoRunnableFiles: 'No .py or .js file',
  devDesktopOnlyRunNote: 'To run Python and Node inside your project folder, use the Windows desktop app (.exe).',
  devConfirmRunTitle: 'Confirm execution',
  devConfirmInstallTitle: 'Confirm package installation',
  devConfirmRunDesc: 'Review the exact command before running. It runs strictly inside the project folder.',
  devConfirmRunFolder: 'Project folder',
  devConfirmRunCommand: 'Command',
  devConfirmRunAction: 'Confirm and run',
  devInstallModalTitle: 'Install libraries',
  devInstallModalDesc: 'Enter package names or leave blank to use requirements.txt / package.json. You will review the exact command before confirming.',
  devInstallRuntimeLabel: 'Runtime',
  devInstallPackagesLabel: 'Packages (space or comma separated)',
  devInstallPackagesPlaceholder: 'e.g. requests pandas  or  express cors',
  devInstallHintReq: 'Blank: installs from requirements.txt',
  devInstallHintPkg: 'Blank: installs from package.json',
  devInstallReviewBtn: 'Review command',
  devInstallInvalidPkg: (list) => `Invalid package name: ${list}`,
  devMissingTitle: (runtime) => `${runtime} is not installed`,
  devMissingPythonSteps: [
    'Download the official Python 3 installer from python.org/downloads.',
    'On the first installer screen, check "Add python.exe to PATH".',
    'Finish installing, then restart Vortex Code.',
    'Click "Check again" below.',
  ],
  devMissingNodeSteps: [
    'Download the official Node.js LTS installer from nodejs.org.',
    'Run the installer keeping the PATH option enabled (npm is included).',
    'Finish installing, then restart Vortex Code.',
    'Click "Check again" below.',
  ],
  devMissingCheckAgain: 'Check again',
  devMissingDownloadLabel: 'Open official site',
  devAutoFixPromptIntro: 'The code exited with an error. Explain the cause briefly and fix the relevant file:',
  devPreviewButton: 'Preview',
  devDownloadCodeZip: 'Download code (ZIP)',
  devFixButton: 'Fix',
  devPreviewIsolatedLabel: 'Isolated preview (no PC access)',
  devPreviewDesktop: 'Desktop',
  devPreviewMobile: 'Mobile',
  devPreviewRebuild: 'Rebuild',
  devPreviewCompiling: 'Building site inside the app...',
  devCompileErrorTitle: 'Could not compile the site',
  devProjectReadyLabel: 'Ready to preview',
  devProjectErrorLabel: 'Build error',
  devProjectFilesCount: (n) => `${n} ${n === 1 ? 'file' : 'files'}`,
  devProgressPlanning: 'Analyzing and planning',
  devProgressWriting: 'Creating project files',
  devProgressCompiling: (a, m) => `Compiling and reviewing (${a}/${m})`,
  devProgressAutoFixing: (a, m) => `Auto-fixing error (${a}/${m})`,
  devProgressDone: 'Project ready',
  devProgressFailed: 'Build failed',
  devStrongModelNote: 'Strongest model active',
  devOpenInBrowser: 'Open in browser',
  devStopServer: 'Stop server',
  devServerActive: (url) => `Local server active at ${url}`,
  devInstallNodeBtn: 'Install Node.js (LTS)',
  devConfirmPackagesBtn: 'Confirm and install packages',
  devUnknownPackagesNotice: (pkgs) => `Additional packages outside the trusted list: ${pkgs}. Confirm to install.`,
  devPreviewScreenshotsTab: 'Screenshots',
  devReviewScreenshotsLabel: 'Visual review (Desktop & Mobile)',
  devTemplateLabel: 'Starter base',
  devUndoButton: 'Undo',
  devUndoSuccess: 'Last change undone.',
  devStageQuestions: 'Questions',
  devStagePlan: 'Plan',
  devStageCode: 'Code',
  devStageCompile: (a, m) => `Build (${a}/${m})`,
  devStageTest: 'Button & link test',
  devStageReview: 'Visual review (Desktop & Mobile)',
  devTestButtonsBtn: 'Test buttons & links',
  devAuditOk: (b, l) => `${b} buttons and ${l} links tested with no errors`,
  devAuditIssues: (n) => `${n} ${n === 1 ? 'issue found' : 'issues found'}`,
  convMenuAria: 'Conversation options',
  convPin: 'Pin',
  convUnpin: 'Unpin',
  convRename: 'Rename',
  convDelete: 'Delete',
  convDeleteConfirmTitle: 'Delete conversation?',
  convDeleteConfirmDesc: 'This will permanently delete the conversation',
  convPinnedLabel: 'Pinned',
};

const ES: Translations = {
  cancel: 'Cancelar',
  confirm: 'Confirmar',
  close: 'Cerrar',
  stop: 'Detener',
  retry: 'Reintentar',
  copy: 'Copiar respuesta',
  copied: 'Copiado',
  listen: 'Escuchar',
  stopVoice: 'Detener voz',
  clear: 'Limpiar',
  remove: 'Eliminar',
  verify: 'Verificar',
  verifyAndSave: 'Verificar y guardar',
  active: 'Activo',
  selected: 'Seleccionado',
  use: 'Usar',
  locked: 'Bloqueado',
  enabled: 'Activado',
  enable: 'Activar',
  disabled: 'Desactivado',
  save: 'Guardar',
  userLabel: 'Tú',
  withVision: 'Con visión',
  noVision: 'Sin visión',
  liveScreenShort: 'Pantalla en vivo',
  newChat: 'Nueva conversación',
  conversations: 'Conversaciones',
  noConversations: 'Tus conversaciones aparecerán aquí.',
  deleteConversation: 'Eliminar conversación',
  callAi: 'Llamar a la IA',
  actionHistory: 'Historial de acciones',
  cursors: 'Cursores',
  downloadExtension: 'Descargar extensión',
  adminPanel: 'Panel Admin',
  settings: 'Configuración',
  signOut: 'Cerrar sesión',
  openMenu: 'Abrir menú',
  closeMenu: 'Cerrar menú',
  actionsBtn: 'Acciones',
  panel: 'Panel',
  panelActive: 'Panel activo',
  callBtn: 'Llamar',
  searchingStatus: 'Buscando...',
  playingStatus: 'Reproduciendo',
  extOff: 'Extensión off',
  extConnected: 'Extensión',
  extReload: 'Recargar',
  welcomeTitle: 'A tus órdenes.',
  welcomeSubtitle:
    'Envía archivos o imágenes, activa la cámara verde en el panel flotante para ver tu pantalla en vivo, o pulsa Llamar para hablar.',
  quickSuggestions: [
    'Busca las últimas noticias de tecnología de hoy',
    'Escribe un script PowerShell para limpiar archivos temporales',
    'Pon Daft Punk en Spotify',
    'Explica cómo optimizar una API Node.js en producción',
  ],
  placeholderDefault: 'Escribe tu mensaje para Vortex Code...',
  placeholderLiveScreen: 'Pantalla en vivo activa — pregunta cualquier cosa...',
  placeholderListening: 'Escuchando... habla ahora.',
  attachTooltip: 'Adjuntar archivo o imagen para análisis',
  screenLockedTooltip: 'Bloqueado: selecciona un modelo con visión',
  screenActiveTooltip: 'Pantalla en vivo activa (verde) — pulsa para detener',
  screenEnableTooltip: 'Activar visión de pantalla en vivo',
  micTooltip: 'Grabar audio para transcribir',
  micStopTooltip: 'Detener dictado',
  stopTooltip: 'Detener respuesta de la IA o acción en curso',
  sendLabel: 'Enviar mensaje',
  stepsDone: 'Pasos completados',
  searchedWeb: (n) => `Buscó en la web (${n} fuentes)`,
  thinking: 'Pensando...',
  interrupted: 'Respuesta detenida.',
  timeoutError: 'Tiempo límite de 15 segundos agotado sin respuesta del modelo.',
  cannotReplyPrefix: 'No pude responder ahora',
  actionStatuses: {
    pending: 'Esperando confirmación',
    running: 'Ejecutando...',
    executed: 'Ejecutado',
    stopped: 'Detenido',
    blocked: 'Bloqueado por seguridad',
    denied: 'Cancelado',
    failed: 'Falló',
    allowed_always: 'Autorizado',
    allowed_once: 'Autorizado',
  },
  reviewBtn: 'Revisar',
  callTitle: 'Llamada inteligente — Vortex Code',
  backToChat: 'Volver al chat',
  seeingScreen: 'Viendo pantalla en vivo',
  voiceBrowser: 'Voz del navegador',
  statusMicMuted: 'Micrófono silenciado',
  statusTranscribing: 'Transcribiendo voz...',
  statusThinkingFast: 'Pensando rápido...',
  statusAiMutedSpeaking: 'IA respondiendo (audio silenciado)',
  statusAiSpeaking: 'Vortex Code hablando...',
  statusListeningUser: 'Escuchando... envía al hacer pausa',
  statusReadySpeak: 'Listo — puedes hablar',
  sphereInterrupt: 'Toca para interrumpir',
  sphereSendNow: 'Toca para enviar ahora',
  sphereWait: 'Espera...',
  sphereListening: 'Escuchando',
  sphereAria: 'Esfera de voz reactiva Vortex',
  muteMic: 'Silenciar mic',
  micMuted: 'Mic silenciado',
  muteAi: 'Silenciar IA',
  aiMuted: 'IA silenciada',
  endCall: 'Colgar llamada',
  callStateListening: 'Escuchando',
  callStateThinking: 'Pensando',
  callStateSpeaking: 'Hablando',
  callStateReconnecting: 'Reconectando',
  statusReconnecting: 'Se cayó la conexión — reconectando...',
  callLiveTag: 'Gemini Live (tiempo real)',
  callFallbackTag: 'Modo voz + texto',
  callTextReplyLabel: 'Respuesta en texto',
  recOpening: 'Abriendo mic...',
  recTranscribing: 'Transcribiendo...',
  recRecording: 'Grabando',
  recSend: 'Enviar',
  recTooShort: 'Audio muy corto. Habla un poco más cerca del micrófono.',
  recFailed: 'No se pudo transcribir el audio.',
  recAria: 'Grabador de audio',
  fpDrag: 'Arrastra para mover el panel flotante',
  fpClose: 'Ocultar panel flotante',
  fpCancel: 'Cancelar comando de voz',
  fpLiveActive: 'IA viendo tu pantalla en vivo',
  fpTranscribing: 'Transcribiendo...',
  fpRecording: 'Escuchando... pulsa para enviar',
  fpListening: 'Escuchando',
  fpThinking: 'Pensando',
  fpSpeaking: 'Hablando',
  fpNoVision: 'Bloqueado: el modelo seleccionado no tiene visión',
  fpScreenOn: 'Pantalla en vivo ACTIVA (verde) — pulsa para detener',
  fpScreenOff: 'Activar visión de pantalla en vivo',
  settingsTitle: 'Configuración',
  settingsSavedNote: 'Toda la configuración y claves se guardan en tu cuenta.',
  settingsCloseAria: 'Cerrar configuración',
  tabFree: 'Modelos gratuitos',
  tabPaid: 'Modelos de pago',
  tabVoice: 'Voz',
  tabCursors: 'Cursores (15)',
  tabSystem: 'Sistema y Panel',
  tabExtension: 'Extensión',
  tabWindows: 'Build Windows',
  tabAdmin: 'Admin',
  freeDesktopVerified: 'Clave válida — elige entre Gemini Flash y Gemini Flash Lite',
  freeDesktopLocked:
    'Verifica tu clave de Google AI Studio abajo para desbloquear Gemini Flash y Gemini Flash Lite',
  freeWebHeader: 'Modelos gratuitos listos para usar ahora (optimizados para rapidez)',
  aiStudioSectionTitle: 'Clave gratuita Google AI Studio (para los 2 modelos Gemini de arriba)',
  aiStudioCardName: 'Google AI Studio (Modelos Gemini)',
  aiStudioCardDescDesktop:
    'Pega tu clave de Google AI Studio y pulsa Verificar. Se cifra en tu PC con safeStorage para Gemini Flash y Gemini Flash Lite.',
  aiStudioCardDescWeb:
    'Obtén tu clave gratuita en AI Studio y pégala aquí para activar Gemini Flash y Gemini Flash Lite.',
  openRouterSection: 'Clave opcional OpenRouter (modelos :free de la comunidad)',
  keyValid: 'Clave válida',
  keyValidSafeStorage: '· Clave válida (safeStorage)',
  keySavedFirebase: '· guardada en tu cuenta Firebase',
  keyUnlockedDesktop:
    'Clave válida y cifrada con safeStorage. Gemini Flash y Gemini Flash Lite están desbloqueados arriba.',
  keyUnlockedWeb: 'Clave válida. Gemini Flash y Gemini Flash Lite están desbloqueados arriba.',
  keyPasteFirst: 'Pega tu clave de API antes de verificar.',
  keyRemovedSafe: 'Clave eliminada del almacenamiento seguro.',
  keyRemovedAccount: 'Clave eliminada de la cuenta.',
  chooseModelLabel: (n) => `Elige el modelo (${n} disponibles con esta clave)`,
  localVoice: 'Voz local',
  testVoice: 'Probar voz',
  speaking: 'Hablando...',
  langSectionTitle: 'Idioma de la interfaz',
  langSectionDesc: 'Elige el idioma para los menús, botones y textos de Vortex Code.',
  langAiNote: 'La IA y la transcripción de voz responden automáticamente en el idioma en que hables o escribas.',
  floatingTitle: 'Panel flotante (Micrófono + Pantalla en vivo)',
  floatingDesc:
    'Cuando el modelo tiene visión, pulsar la cámara la pone VERDE y la IA ve tu pantalla en vivo.',
  positionTop: 'Posicionar arriba',
  positionCenter: 'Posicionar al centro',
  bgTitle: 'Ejecutar en segundo plano (Windows)',
  bgDesc:
    'Al cerrar la ventana en la app (.exe), Vortex Code sigue en la bandeja del sistema con Ctrl+Shift+V.',
  passwordTitle: 'Cambiar contraseña de la cuenta',
  passwordEmailLink: 'Prefiero recibir enlace por correo',
  sending: 'Enviando...',
  passwordCurrent: 'Contraseña actual',
  passwordNew: 'Nueva contraseña',
  passwordConfirm: 'Confirmar nueva contraseña',
  passwordUpdateBtn: 'Actualizar contraseña',
  permissionsTitle: 'Permisos permanentes ("Permitir siempre")',
  permissionsEmpty: 'Aún no hay permisos permanentes guardados.',
  permissionsNote: 'No vuelve a preguntar hasta revocar',
  revoke: 'Revocar',
  musicPlatformTitle: 'Plataforma de música predeterminada',
  musicPlatformDesc:
    'Por defecto Vortex siempre pregunta dónde reproducir (Spotify, YouTube, YouTube Music, Deezer o SoundCloud) y nunca cambia sin tu autorización.',
  extCheckNow: 'Verificar ahora',
  extDownloadZip: 'Descargar',
  extDisconnectedLabel: 'Desconectada',
  extConnectedLabel: 'Conectada',
  extReloadLabel: 'Actualiza a',
  extStepsTitle: 'Cómo instalar o actualizar en Opera GX, Chrome, Edge o Brave',
  windowsTitle: 'Compilación automática Windows (.exe) en GitHub',
  cursorWinTitle: 'Aplicar cursor también en Windows',
  cursorWinDesc:
    'Cuando está activo en la app (.exe), el cursor elegido permanece en Windows hasta cambiarlo o restaurar.',
  cursorWinOn: 'Activo en el PC',
  cursorWinOff: 'Usar en mi PC también',
  cursorRestore: 'Restaurar predeterminado',
  historyTitle: 'Historial de acciones en el PC',
  historySubtitleDesktop: 'Registro local del ejecutor de escritorio (apps, bloqueo, energía, PowerShell).',
  historySubtitleWeb: 'Las acciones en el PC solo se ejecutan en la app de Windows (.exe).',
  historyAll: (n) => `Todas (${n})`,
  historySuccess: (n) => `Éxito (${n})`,
  historyIssues: (n) => `Errores / Detenidas (${n})`,
  historyBlocked: (n) => `Bloqueadas (${n})`,
  historyEmpty: 'No hay acciones registradas en este filtro.',
  historyEmptyHint:
    'Pide a Vortex abrir una app, bloquear la pantalla o ejecutar un comando PowerShell en Windows.',
  historyOutput: 'Salida',
  historyError: 'Error',
  historyExitCode: (code) => `· salida ${code}`,
  historyStatus: {
    pending_confirm: 'Pendiente',
    running: 'Ejecutando',
    success: 'Éxito',
    error: 'Error',
    cancelled: 'Cancelada',
    stopped: 'Detenida',
    blocked: 'Bloqueada',
  },
  permShutdownTitle: 'Confirmar apagado del PC',
  permRestartTitle: 'Confirmar reinicio del PC',
  permCommandTitle: 'Confirmar comando PowerShell',
  permGenericTitle: 'Solicitud de permiso',
  permShutdownDesc: 'El equipo solo se apagará si pulsas Confirmar.',
  permRestartDesc: 'El equipo solo se reiniciará si pulsas Confirmar.',
  permCommandDesc: 'Revisa el comando exacto antes de ejecutar en Windows.',
  permExpiresIn: 'La confirmación expira en',
  permCountdownNote:
    'Sin pulsar Confirmar, la acción se cancela automáticamente tras 30 segundos.',
  permRunNow: 'Ejecutar comando ahora',
  permAllowBtn: 'Permitir',
  permAllowReadSession: 'Permitir lectura en esta sesión',
  permFolderLabel: 'Carpeta',
  permReasonLabel: 'Motivo',
  permSourceLabel: 'Origen',
  permSizeLabel: 'Tamaño',
  permSignatureLabel: 'Firma digital',
  permAlwaysConfirmNote:
    'Borrar, instalar, descargar, registro y admin siempre piden confirmación.',
  devModelLabel: 'Modelo Dev',
  devReadOnlyActive: 'Lectura permitida en sesión',
  permAllowAlways: 'Permitir siempre',
  permAllowOnce: 'Permitir solo ahora',
  permDeny: 'Negar',
  providerFree: 'Gratis',
  tabChatMode: 'Chat',
  tabDevMode: 'Dev',
  createProject: 'Crear proyecto',
  devWelcomeTitle: 'Modo Dev — Vortex Code',
  devWelcomeSubtitle:
    'Enfocado solo en programación. Elige una carpeta en tu PC para crear y editar archivos y descargar en ZIP.',
  devQuickSuggestions: [
    'Quiero crear un sitio web para mi negocio',
    'Crea un juego de Snake en un solo archivo HTML, CSS y JS',
    'Crea una landing page oscura con hero, funciones y contacto',
    'Crea una API REST sencilla en Node.js + Express',
  ],
  devPlaceholder: 'Describe el proyecto o cambio de código...',
  devProjectTitle: 'Proyecto',
  devNoProjectTitle: 'Ninguna carpeta abierta',
  devNoProjectDesc:
    'Elige una carpeta en tu PC para que la IA edite archivos solo dentro de ella.',
  devWebMemoryNote: 'Proyecto en el navegador (exporta en ZIP)',
  devWebModalDesc:
    'Ponle nombre al proyecto. En la app de escritorio (.exe), eliges directamente una carpeta en Windows.',
  devProjectNameLabel: 'Nombre de la carpeta',
  devFilesHeader: 'Archivos',
  devModifiedShort: 'modificados',
  devChangeFolder: 'Cambiar carpeta',
  devEmptyFolder: 'Carpeta vacía. Pide a la IA crear los primeros archivos.',
  devRefreshFiles: 'Actualizar archivos',
  devDownloadZip: 'Descargar ZIP',
  devSelectFileHint: 'Haz clic en un archivo arriba para ver el código o los cambios.',
  devDiffTab: 'Cambios',
  devCodeTab: 'Código',
  devCreatedLabel: 'Creado',
  devEditedLabel: 'Editado',
  devDeletedLabel: 'Eliminado',
  devFilesChangedTitle: (n) => `${n} ${n === 1 ? 'archivo modificado' : 'archivos modificados'}`,
  devToggleFilesPanel: 'Archivos',
  devNoFolderBanner: 'Sin carpeta seleccionada — elige un proyecto para guardar los archivos.',
  devRunButton: 'Ejecutar',
  devInstallLibsButton: 'Instalar libs',
  devConsoleTitle: 'Consola',
  devConsoleEmpty: 'La salida y los errores de Python o Node aparecerán aquí.',
  devConsoleRunning: 'Ejecutando...',
  devConsoleSucceeded: (code) => `Completado (código ${code})`,
  devConsoleFailed: (code) => `Error${code !== null ? ` (código ${code})` : ''}`,
  devConsoleStopped: 'Detenido',
  devFixWithAi: 'Corregir con IA',
  devNoRunnableFiles: 'Sin archivo .py o .js',
  devDesktopOnlyRunNote: 'Para ejecutar Python y Node en la carpeta del proyecto, usa la app de Windows (.exe).',
  devConfirmRunTitle: 'Confirmar ejecución',
  devConfirmInstallTitle: 'Confirmar instalación de librerías',
  devConfirmRunDesc: 'Revisa el comando exacto antes de ejecutarlo. Solo corre dentro de la carpeta del proyecto.',
  devConfirmRunFolder: 'Carpeta del proyecto',
  devConfirmRunCommand: 'Comando',
  devConfirmRunAction: 'Confirmar y ejecutar',
  devInstallModalTitle: 'Instalar librerías',
  devInstallModalDesc: 'Escribe los paquetes o déjalo vacío para usar requirements.txt / package.json. Verás el comando antes de confirmar.',
  devInstallRuntimeLabel: 'Entorno',
  devInstallPackagesLabel: 'Paquetes (separados por espacio o coma)',
  devInstallPackagesPlaceholder: 'Ej.: requests pandas  o  express cors',
  devInstallHintReq: 'Vacío: instala desde requirements.txt',
  devInstallHintPkg: 'Vacío: instala desde package.json',
  devInstallReviewBtn: 'Revisar comando',
  devInstallInvalidPkg: (list) => `Nombre de paquete inválido: ${list}`,
  devMissingTitle: (runtime) => `${runtime} no está instalado`,
  devMissingPythonSteps: [
    'Descarga el instalador oficial de Python 3 en python.org/downloads.',
    'Marca la casilla "Add python.exe to PATH" en la primera pantalla.',
    'Finaliza la instalación y reinicia Vortex Code.',
    'Haz clic en "Verificar de nuevo" abajo.',
  ],
  devMissingNodeSteps: [
    'Descarga la versión LTS oficial de Node.js en nodejs.org.',
    'Ejecuta el instalador manteniendo la opción PATH activada (incluye npm).',
    'Finaliza la instalación y reinicia Vortex Code.',
    'Haz clic en "Verificar de nuevo" abajo.',
  ],
  devMissingCheckAgain: 'Verificar de nuevo',
  devMissingDownloadLabel: 'Abrir sitio oficial',
  devAutoFixPromptIntro: 'El código terminó con un error. Explica brevemente la causa y corrige el archivo necesario:',
  devPreviewButton: 'Visualizar',
  devDownloadCodeZip: 'Descargar código (ZIP)',
  devFixButton: 'Corregir',
  devPreviewIsolatedLabel: 'Vista aislada (sin acceso al PC)',
  devPreviewDesktop: 'Computadora',
  devPreviewMobile: 'Celular',
  devPreviewRebuild: 'Recompilar',
  devPreviewCompiling: 'Compilando el sitio en la app...',
  devCompileErrorTitle: 'No se pudo compilar el sitio',
  devProjectReadyLabel: 'Listo para visualizar',
  devProjectErrorLabel: 'Error al compilar',
  devProjectFilesCount: (n) => `${n} ${n === 1 ? 'archivo' : 'archivos'}`,
  devProgressPlanning: 'Analizando y planificando',
  devProgressWriting: 'Creando archivos del proyecto',
  devProgressCompiling: (a, m) => `Compilando y revisando (${a}/${m})`,
  devProgressAutoFixing: (a, m) => `Corrigiendo error automáticamente (${a}/${m})`,
  devProgressDone: 'Proyecto listo',
  devProgressFailed: 'Error de compilación',
  devStrongModelNote: 'Modelo más fuerte activo',
  devOpenInBrowser: 'Abrir en el navegador',
  devStopServer: 'Detener servidor',
  devServerActive: (url) => `Servidor local activo en ${url}`,
  devInstallNodeBtn: 'Instalar Node.js (LTS)',
  devConfirmPackagesBtn: 'Confirmar e instalar paquetes',
  devUnknownPackagesNotice: (pkgs) => `Paquetes adicionales fuera de la lista estándar: ${pkgs}. Confirma para instalar.`,
  devPreviewScreenshotsTab: 'Capturas',
  devReviewScreenshotsLabel: 'Revisión visual (Computadora y Celular)',
  devTemplateLabel: 'Base inicial',
  devUndoButton: 'Deshacer',
  devUndoSuccess: 'Último cambio deshecho.',
  devStageQuestions: 'Preguntas',
  devStagePlan: 'Plan',
  devStageCode: 'Código',
  devStageCompile: (a, m) => `Compilación (${a}/${m})`,
  devStageTest: 'Prueba de botones y enlaces',
  devStageReview: 'Revisión visual (PC y móvil)',
  devTestButtonsBtn: 'Probar botones y enlaces',
  devAuditOk: (b, l) => `${b} botones y ${l} enlaces probados sin errores`,
  devAuditIssues: (n) => `${n} ${n === 1 ? 'problema encontrado' : 'problemas encontrados'}`,
  convMenuAria: 'Opciones de conversación',
  convPin: 'Fijar',
  convUnpin: 'Desfijar',
  convRename: 'Renombrar',
  convDelete: 'Eliminar',
  convDeleteConfirmTitle: '¿Eliminar conversación?',
  convDeleteConfirmDesc: 'Esta acción eliminará permanentemente la conversación',
  convPinnedLabel: 'Fijadas',
};

const FR: Translations = {
  cancel: 'Annuler',
  confirm: 'Confirmer',
  close: 'Fermer',
  stop: 'Arrêter',
  retry: 'Réessayer',
  copy: 'Copier la réponse',
  copied: 'Copié',
  listen: 'Écouter',
  stopVoice: 'Arrêter la voix',
  clear: 'Effacer',
  remove: 'Supprimer',
  verify: 'Vérifier',
  verifyAndSave: 'Vérifier et enregistrer',
  active: 'Actif',
  selected: 'Sélectionné',
  use: 'Utiliser',
  locked: 'Verrouillé',
  enabled: 'Activé',
  enable: 'Activer',
  disabled: 'Désactivé',
  save: 'Enregistrer',
  userLabel: 'Vous',
  withVision: 'Vision',
  noVision: 'Texte seul',
  liveScreenShort: 'Écran en direct',
  newChat: 'Nouvelle discussion',
  conversations: 'Conversations',
  noConversations: 'Vos conversations apparaîtront ici.',
  deleteConversation: 'Supprimer la conversation',
  callAi: 'Appeler l’IA',
  actionHistory: 'Historique des actions',
  cursors: 'Curseurs',
  downloadExtension: 'Extension',
  adminPanel: 'Admin',
  settings: 'Paramètres',
  signOut: 'Déconnexion',
  openMenu: 'Ouvrir le menu',
  closeMenu: 'Fermer le menu',
  actionsBtn: 'Actions',
  panel: 'Panneau',
  panelActive: 'Panneau actif',
  callBtn: 'Appeler',
  searchingStatus: 'Recherche...',
  playingStatus: 'Lecture',
  extOff: 'Extension off',
  extConnected: 'Extension',
  extReload: 'Recharger',
  welcomeTitle: 'À vos ordres.',
  welcomeSubtitle:
    'Envoyez des fichiers ou images, activez la caméra verte sur le panneau flottant pour partager votre écran, ou cliquez sur Appeler.',
  quickSuggestions: [
    'Recherche les dernières actualités tech d’aujourd’hui',
    'Écris un script PowerShell pour nettoyer les fichiers temporaires',
    'Lance Daft Punk sur Spotify',
    'Explique comment optimiser une API Node.js en production',
  ],
  placeholderDefault: 'Écrivez votre message pour Vortex Code...',
  placeholderLiveScreen: 'Écran en direct actif — posez vos questions...',
  placeholderListening: 'Écoute en cours... parlez maintenant.',
  attachTooltip: 'Joindre un fichier ou une image',
  screenLockedTooltip: 'Verrouillé : choisissez un modèle avec vision',
  screenActiveTooltip: 'Écran en direct actif (vert) — cliquez pour arrêter',
  screenEnableTooltip: 'Activer la vision d’écran en direct',
  micTooltip: 'Enregistrer pour transcrire',
  micStopTooltip: 'Arrêter la dictée',
  stopTooltip: 'Arrêter la réponse ou l’action en cours',
  sendLabel: 'Envoyer le message',
  stepsDone: 'Étapes terminées',
  searchedWeb: (n) => `Recherche web (${n} sources)`,
  thinking: 'Réflexion...',
  interrupted: 'Réponse arrêtée.',
  timeoutError: 'Délai de 15 secondes dépassé sans réponse du modèle.',
  cannotReplyPrefix: 'Impossible de répondre maintenant',
  actionStatuses: {
    pending: 'En attente de confirmation',
    running: 'En cours...',
    executed: 'Exécuté',
    stopped: 'Arrêté',
    blocked: 'Bloqué par sécurité',
    denied: 'Annulé',
    failed: 'Échec',
    allowed_always: 'Autorisé',
    allowed_once: 'Autorisé',
  },
  reviewBtn: 'Vérifier',
  callTitle: 'Appel vocal — Vortex Code',
  backToChat: 'Retour au chat',
  seeingScreen: 'Voit l’écran en direct',
  voiceBrowser: 'Voix du navigateur',
  statusMicMuted: 'Micro coupé',
  statusTranscribing: 'Transcription...',
  statusThinkingFast: 'Réflexion...',
  statusAiMutedSpeaking: 'IA répond (audio coupé)',
  statusAiSpeaking: 'Vortex Code parle...',
  statusListeningUser: 'Écoute... envoi à la pause',
  statusReadySpeak: 'Prêt — vous pouvez parler',
  sphereInterrupt: 'Touchez pour interrompre',
  sphereSendNow: 'Touchez pour envoyer',
  sphereWait: 'Patientez...',
  sphereListening: 'À l’écoute',
  sphereAria: 'Sphère vocale réactive Vortex',
  muteMic: 'Couper le micro',
  micMuted: 'Micro coupé',
  muteAi: 'Couper l’IA',
  aiMuted: 'IA coupée',
  endCall: 'Raccrocher',
  callStateListening: 'Écoute',
  callStateThinking: 'Réflexion',
  callStateSpeaking: 'Parle',
  callStateReconnecting: 'Reconnexion',
  statusReconnecting: 'Connexion perdue — reconnexion...',
  callLiveTag: 'Gemini Live (temps réel)',
  callFallbackTag: 'Mode voix + texte',
  callTextReplyLabel: 'Réponse texte',
  recOpening: 'Ouverture micro...',
  recTranscribing: 'Transcription...',
  recRecording: 'Enregistrement',
  recSend: 'Envoyer',
  recTooShort: 'Audio trop court. Parlez plus près du micro.',
  recFailed: 'Impossible de transcrire l’audio.',
  recAria: 'Enregistreur audio',
  fpDrag: 'Glisser pour déplacer le panneau',
  fpClose: 'Masquer le panneau flottant',
  fpCancel: 'Annuler la commande vocale',
  fpLiveActive: 'IA voit votre écran en direct',
  fpTranscribing: 'Transcription...',
  fpRecording: 'Écoute... cliquez pour envoyer',
  fpListening: 'Écoute',
  fpThinking: 'Réflexion',
  fpSpeaking: 'Parle',
  fpNoVision: 'Verrouillé : modèle sans vision',
  fpScreenOn: 'Écran en direct ACTIF (vert) — cliquez pour arrêter',
  fpScreenOff: 'Activer la vision d’écran en direct',
  settingsTitle: 'Paramètres',
  settingsSavedNote: 'Tous les paramètres et clés sont sauvegardés sur votre compte.',
  settingsCloseAria: 'Fermer les paramètres',
  tabFree: 'Modèles gratuits',
  tabPaid: 'Modèles payants',
  tabVoice: 'Voix',
  tabCursors: 'Curseurs (15)',
  tabSystem: 'Système & Panneau',
  tabExtension: 'Extension',
  tabWindows: 'Build Windows',
  tabAdmin: 'Admin',
  freeDesktopVerified: 'Clé valide — choisissez entre Gemini Flash et Gemini Flash Lite',
  freeDesktopLocked:
    'Vérifiez votre clé Google AI Studio ci-dessous pour débloquer Gemini Flash et Gemini Flash Lite',
  freeWebHeader: 'Modèles gratuits prêts à l’emploi (optimisés pour la rapidité)',
  aiStudioSectionTitle: 'Clé gratuite Google AI Studio (pour les 2 modèles Gemini ci-dessus)',
  aiStudioCardName: 'Google AI Studio (Modèles Gemini)',
  aiStudioCardDescDesktop:
    'Collez votre clé Google AI Studio puis cliquez sur Vérifier. Elle est chiffrée via safeStorage pour Gemini Flash et Gemini Flash Lite.',
  aiStudioCardDescWeb:
    'Récupérez votre clé gratuite sur AI Studio et collez-la ici pour activer Gemini Flash et Gemini Flash Lite.',
  openRouterSection: 'Clé optionnelle OpenRouter (modèles :free de la communauté)',
  keyValid: 'Clé valide',
  keyValidSafeStorage: '· Clé valide (safeStorage)',
  keySavedFirebase: '· enregistrée dans Firebase',
  keyUnlockedDesktop:
    'Clé valide et chiffrée via safeStorage. Gemini Flash et Gemini Flash Lite sont débloqués ci-dessus.',
  keyUnlockedWeb: 'Clé valide. Gemini Flash et Gemini Flash Lite sont débloqués ci-dessus.',
  keyPasteFirst: 'Collez votre clé API avant de vérifier.',
  keyRemovedSafe: 'Clé supprimée du stockage sécurisé.',
  keyRemovedAccount: 'Clé supprimée du compte.',
  chooseModelLabel: (n) => `Choisissez le modèle (${n} disponibles)`,
  localVoice: 'Voix locale',
  testVoice: 'Tester la voix',
  speaking: 'Parle...',
  langSectionTitle: 'Langue de l’interface',
  langSectionDesc: 'Choisissez la langue des menus, boutons et libellés de Vortex Code.',
  langAiNote: 'L’IA et la transcription vocale répondent automatiquement dans la langue que vous utilisez.',
  floatingTitle: 'Panneau flottant (Micro + Écran en direct)',
  floatingDesc:
    'Si le modèle gère la vision, la caméra devient VERTE et partage l’écran en direct.',
  positionTop: 'Placer en haut',
  positionCenter: 'Placer au centre',
  bgTitle: 'Arrière-plan (Windows)',
  bgDesc:
    'En fermant la fenêtre (.exe), Vortex Code reste actif dans la barre des tâches (Ctrl+Shift+V).',
  passwordTitle: 'Changer le mot de passe',
  passwordEmailLink: 'Recevoir un lien par e-mail',
  sending: 'Envoi...',
  passwordCurrent: 'Mot de passe actuel',
  passwordNew: 'Nouveau mot de passe',
  passwordConfirm: 'Confirmer le mot de passe',
  passwordUpdateBtn: 'Mettre à jour',
  permissionsTitle: 'Autorisations permanentes',
  permissionsEmpty: 'Aucune autorisation permanente enregistrée.',
  permissionsNote: 'Ne redemande plus jusqu’à révocation',
  revoke: 'Révoquer',
  musicPlatformTitle: 'Plateforme musicale par défaut',
  musicPlatformDesc:
    'Par défaut Vortex demande toujours où lire (Spotify, YouTube, YouTube Music, Deezer ou SoundCloud) et ne change jamais sans votre accord.',
  extCheckNow: 'Vérifier',
  extDownloadZip: 'Télécharger',
  extDisconnectedLabel: 'Déconnectée',
  extConnectedLabel: 'Connectée',
  extReloadLabel: 'Mettre à jour vers',
  extStepsTitle: 'Comment installer ou mettre à jour sur Opera GX, Chrome, Edge ou Brave',
  windowsTitle: 'Build Windows (.exe) automatique sur GitHub',
  cursorWinTitle: 'Appliquer aussi sur Windows',
  cursorWinDesc:
    'Sur l’application (.exe), le curseur choisi reste actif sur Windows jusqu’à restauration.',
  cursorWinOn: 'Actif sur Windows',
  cursorWinOff: 'Utiliser sur Windows',
  cursorRestore: 'Restaurer par défaut',
  historyTitle: 'Historique des actions PC',
  historySubtitleDesktop: 'Journal local de l’exécuteur Windows (apps, verrouillage, énergie, PowerShell).',
  historySubtitleWeb: 'Les actions PC fonctionnent uniquement sur l’app Windows (.exe).',
  historyAll: (n) => `Toutes (${n})`,
  historySuccess: (n) => `Réussies (${n})`,
  historyIssues: (n) => `Erreurs / Arrêts (${n})`,
  historyBlocked: (n) => `Bloquées (${n})`,
  historyEmpty: 'Aucune action pour ce filtre.',
  historyEmptyHint:
    'Demandez à Vortex d’ouvrir une application, verrouiller l’écran ou exécuter PowerShell.',
  historyOutput: 'Sortie',
  historyError: 'Erreur',
  historyExitCode: (code) => `· code ${code}`,
  historyStatus: {
    pending_confirm: 'En attente',
    running: 'En cours',
    success: 'Succès',
    error: 'Erreur',
    cancelled: 'Annulée',
    stopped: 'Arrêtée',
    blocked: 'Bloquée',
  },
  permShutdownTitle: 'Confirmer l’arrêt du PC',
  permRestartTitle: 'Confirmer le redémarrage du PC',
  permCommandTitle: 'Confirmer la commande PowerShell',
  permGenericTitle: 'Demande d’autorisation',
  permShutdownDesc: 'L’ordinateur s’éteindra uniquement si vous cliquez sur Confirmer.',
  permRestartDesc: 'L’ordinateur redémarrera uniquement si vous cliquez sur Confirmer.',
  permCommandDesc: 'Vérifiez la commande exacte avant l’exécution sur Windows.',
  permExpiresIn: 'Confirmation valable pendant',
  permCountdownNote:
    'Sans clic sur Confirmer, l’action est annulée automatiquement après 30 secondes.',
  permRunNow: 'Exécuter maintenant',
  permAllowBtn: 'Autoriser',
  permAllowReadSession: 'Autoriser la lecture pour cette session',
  permFolderLabel: 'Dossier',
  permReasonLabel: 'Motif',
  permSourceLabel: 'Source',
  permSizeLabel: 'Taille',
  permSignatureLabel: 'Signature numérique',
  permAlwaysConfirmNote:
    'Supprimer, installer, télécharger, registre et admin demandent toujours confirmation.',
  devModelLabel: 'Modèle Dev',
  devReadOnlyActive: 'Lecture autorisée pour la session',
  permAllowAlways: 'Toujours autoriser',
  permAllowOnce: 'Autoriser une fois',
  permDeny: 'Refuser',
  providerFree: 'Gratuit',
  tabChatMode: 'Chat',
  tabDevMode: 'Dev',
  createProject: 'Créer un projet',
  devWelcomeTitle: 'Mode Dev — Vortex Code',
  devWelcomeSubtitle:
    'Dédié au code. Choisissez un dossier sur votre PC pour créer/modifier vos fichiers et exporter en ZIP.',
  devQuickSuggestions: [
    'Je veux créer un site web pour mon entreprise',
    'Crée un jeu Snake dans un seul fichier HTML, CSS et JS',
    'Crée une landing page sombre avec hero, fonctionnalités et contact',
    'Crée une API REST simple en Node.js + Express',
  ],
  devPlaceholder: 'Décrivez le projet ou la modification...',
  devProjectTitle: 'Projet',
  devNoProjectTitle: 'Aucun dossier ouvert',
  devNoProjectDesc:
    'Choisissez un dossier sur votre PC afin que l’IA modifie les fichiers uniquement à l’intérieur.',
  devWebMemoryNote: 'Projet navigateur (export ZIP)',
  devWebModalDesc:
    'Nommez votre projet. Sur l’app Windows (.exe), vous choisissez directement le dossier.',
  devProjectNameLabel: 'Nom du dossier',
  devFilesHeader: 'Fichiers',
  devModifiedShort: 'modifiés',
  devChangeFolder: 'Changer de dossier',
  devEmptyFolder: 'Dossier vide. Demandez à l’IA de créer les premiers fichiers.',
  devRefreshFiles: 'Actualiser',
  devDownloadZip: 'Télécharger ZIP',
  devSelectFileHint: 'Cliquez sur un fichier ci-dessus pour voir le code ou les changements.',
  devDiffTab: 'Changements',
  devCodeTab: 'Code',
  devCreatedLabel: 'Créé',
  devEditedLabel: 'Modifié',
  devDeletedLabel: 'Supprimé',
  devFilesChangedTitle: (n) => `${n} ${n === 1 ? 'fichier modifié' : 'fichiers modifiés'}`,
  devToggleFilesPanel: 'Fichiers',
  devNoFolderBanner: 'Aucun dossier sélectionné — créez un projet pour enregistrer les fichiers.',
  devRunButton: 'Exécuter',
  devInstallLibsButton: 'Installer libs',
  devConsoleTitle: 'Console',
  devConsoleEmpty: 'La sortie et les erreurs Python ou Node apparaîtront ici.',
  devConsoleRunning: 'Exécution...',
  devConsoleSucceeded: (code) => `Terminé (code ${code})`,
  devConsoleFailed: (code) => `Erreur${code !== null ? ` (code ${code})` : ''}`,
  devConsoleStopped: 'Arrêté',
  devFixWithAi: 'Corriger avec l’IA',
  devNoRunnableFiles: 'Aucun fichier .py ou .js',
  devDesktopOnlyRunNote: 'Pour exécuter Python et Node dans le dossier du projet, utilisez l’app Windows (.exe).',
  devConfirmRunTitle: 'Confirmer l’exécution',
  devConfirmInstallTitle: 'Confirmer l’installation des paquets',
  devConfirmRunDesc: 'Vérifiez la commande exacte avant de lancer. Elle s’exécute uniquement dans le dossier du projet.',
  devConfirmRunFolder: 'Dossier du projet',
  devConfirmRunCommand: 'Commande',
  devConfirmRunAction: 'Confirmer et exécuter',
  devInstallModalTitle: 'Installer des bibliothèques',
  devInstallModalDesc: 'Saisissez les paquets ou laissez vide pour utiliser requirements.txt / package.json. Vous verrez la commande avant confirmation.',
  devInstallRuntimeLabel: 'Environnement',
  devInstallPackagesLabel: 'Paquets (séparés par espace ou virgule)',
  devInstallPackagesPlaceholder: 'Ex. : requests pandas  ou  express cors',
  devInstallHintReq: 'Vide : installe depuis requirements.txt',
  devInstallHintPkg: 'Vide : installe depuis package.json',
  devInstallReviewBtn: 'Vérifier la commande',
  devInstallInvalidPkg: (list) => `Nom de paquet invalide : ${list}`,
  devMissingTitle: (runtime) => `${runtime} n’est pas installé`,
  devMissingPythonSteps: [
    'Téléchargez l’installateur officiel Python 3 sur python.org/downloads.',
    'Cochez "Add python.exe to PATH" sur le premier écran.',
    'Terminez l’installation puis redémarrez Vortex Code.',
    'Cliquez sur "Vérifier à nouveau" ci-dessous.',
  ],
  devMissingNodeSteps: [
    'Téléchargez la version LTS officielle de Node.js sur nodejs.org.',
    'Lancez l’installateur en gardant l’option PATH activée (npm inclus).',
    'Terminez l’installation puis redémarrez Vortex Code.',
    'Cliquez sur "Vérifier à nouveau" ci-dessous.',
  ],
  devMissingCheckAgain: 'Vérifier à nouveau',
  devMissingDownloadLabel: 'Ouvrir le site officiel',
  devAutoFixPromptIntro: 'Le code s’est terminé avec une erreur. Expliquez brièvement la cause et corrigez le fichier concerné :',
  devPreviewButton: 'Aperçu',
  devDownloadCodeZip: 'Télécharger le code (ZIP)',
  devFixButton: 'Corriger',
  devPreviewIsolatedLabel: 'Aperçu isolé (sans accès au PC)',
  devPreviewDesktop: 'Ordinateur',
  devPreviewMobile: 'Mobile',
  devPreviewRebuild: 'Recompiler',
  devPreviewCompiling: 'Compilation du site dans l’app...',
  devCompileErrorTitle: 'Impossible de compiler le site',
  devProjectReadyLabel: 'Prêt à prévisualiser',
  devProjectErrorLabel: 'Erreur de compilation',
  devProjectFilesCount: (n) => `${n} ${n === 1 ? 'fichier' : 'fichiers'}`,
  devProgressPlanning: 'Analyse et planification',
  devProgressWriting: 'Création des fichiers du projet',
  devProgressCompiling: (a, m) => `Compilation et vérification (${a}/${m})`,
  devProgressAutoFixing: (a, m) => `Correction automatique (${a}/${m})`,
  devProgressDone: 'Projet prêt',
  devProgressFailed: 'Échec de compilation',
  devStrongModelNote: 'Modèle le plus puissant actif',
  devOpenInBrowser: 'Ouvrir dans le navigateur',
  devStopServer: 'Arrêter le serveur',
  devServerActive: (url) => `Serveur local actif sur ${url}`,
  devInstallNodeBtn: 'Installer Node.js (LTS)',
  devConfirmPackagesBtn: 'Confirmer et installer',
  devUnknownPackagesNotice: (pkgs) => `Paquets supplémentaires détectés : ${pkgs}. Confirmez pour installer.`,
  devPreviewScreenshotsTab: 'Captures',
  devReviewScreenshotsLabel: 'Revue visuelle (Ordinateur et Mobile)',
  devTemplateLabel: 'Base de départ',
  devUndoButton: 'Annuler',
  devUndoSuccess: 'Dernière modification annulée.',
  devStageQuestions: 'Questions',
  devStagePlan: 'Plan',
  devStageCode: 'Code',
  devStageCompile: (a, m) => `Compilation (${a}/${m})`,
  devStageTest: 'Test des boutons et liens',
  devStageReview: 'Revue visuelle (PC et mobile)',
  devTestButtonsBtn: 'Tester boutons et liens',
  devAuditOk: (b, l) => `${b} boutons et ${l} liens testés sans erreur`,
  devAuditIssues: (n) => `${n} ${n === 1 ? 'problème trouvé' : 'problèmes trouvés'}`,
  convMenuAria: 'Options de conversation',
  convPin: 'Épingler',
  convUnpin: 'Désépingler',
  convRename: 'Renommer',
  convDelete: 'Supprimer',
  convDeleteConfirmTitle: 'Supprimer la conversation ?',
  convDeleteConfirmDesc: 'Cette action supprimera définitivement la conversation',
  convPinnedLabel: 'Épinglées',
};

const DICTIONARIES: Record<AppLanguage, Translations> = {
  pt: PT,
  en: EN,
  es: ES,
  fr: FR,
};

export function getTranslations(lang: AppLanguage): Translations {
  return DICTIONARIES[lang] || PT;
}
