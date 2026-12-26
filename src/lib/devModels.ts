import type { ChatProviderId } from '../types/vortex';

export interface DevModelOption {
  id: string;
  label: string;
  note?: string;
  hasVision: boolean;
  isFree?: boolean;
}

export interface DevModelSelection {
  provider: ChatProviderId;
  model: string;
  hasVision: boolean;
}

export const DEV_MODEL_STORAGE_KEY = 'vortex_dev_model_choice_v1';

/**
 * LISTA OFICIAL DE MODELOS DE PROGRAMAÇÃO DA ABA DEV.
 * Edite apenas este bloco para adicionar, remover ou reordenar modelos de código.
 * Modelos de voz, imagem, embedding e modelos "lite" são sempre bloqueados na aba Dev.
 */
export const CURATED_DEV_MODELS: Record<ChatProviderId, DevModelOption[]> = {
  free_gemini: [
    {
      id: 'gemini-helium',
      label: 'Gemini Helium (Recomendado)',
      note: 'Mais forte para sites e código',
      hasVision: true,
      isFree: true,
    },
    {
      id: 'gemini-2.5-pro',
      label: 'Gemini 2.5 Pro',
      note: 'Raciocínio profundo para arquitetura',
      hasVision: true,
      isFree: false,
    },
    {
      id: 'gemini-2.5-flash',
      label: 'Gemini 2.5 Flash',
      note: 'Rápido e sólido para ajustes',
      hasVision: true,
      isFree: true,
    },
  ],
  openai: [
    { id: 'gpt-4.1', label: 'GPT-4.1', note: 'Excelente para código e refatoração', hasVision: true, isFree: false },
    { id: 'o3', label: 'o3', note: 'Raciocínio complexo', hasVision: true, isFree: false },
    { id: 'o4', label: 'o4', note: 'Análise técnica avançada', hasVision: true, isFree: false },
    { id: 'gpt-4o', label: 'GPT-4o', note: 'Equilibrado com visão', hasVision: true, isFree: false },
  ],
  anthropic: [
    { id: 'claude-sonnet-4-20250514', label: 'Claude Sonnet 4', note: 'Forte em código React/TS', hasVision: true, isFree: false },
    { id: 'claude-opus-4-20250514', label: 'Claude Opus 4', note: 'Arquitetura complexa', hasVision: true, isFree: false },
    { id: 'claude-3-7-sonnet-20250219', label: 'Claude 3.7 Sonnet', note: 'Ótimo para edição precisa', hasVision: true, isFree: false },
  ],
  xai: [
    { id: 'grok-4', label: 'Grok 4', note: 'Mais forte da xAI para código', hasVision: true, isFree: false },
    { id: 'grok-3', label: 'Grok 3', note: 'Bom para web e scripts', hasVision: true, isFree: false },
  ],
  groq: [
    { id: 'llama-3.3-70b-versatile', label: 'Llama 3.3 70B', note: 'Rápido para código geral', hasVision: false, isFree: true },
    { id: 'qwen-qwq-32b', label: 'Qwen QwQ 32B', note: 'Bom raciocínio de código', hasVision: false, isFree: true },
    { id: 'meta-llama/llama-4-maverick-17b-128e-instruct', label: 'Llama 4 Maverick', note: 'Multimodal', hasVision: true, isFree: true },
  ],
  openrouter: [
    { id: 'anthropic/claude-sonnet-4', label: 'Claude Sonnet 4', note: 'Excelente para código', hasVision: true, isFree: false },
    { id: 'openai/gpt-4.1', label: 'GPT-4.1', note: 'Excelente para código', hasVision: true, isFree: false },
    { id: 'google/gemini-2.5-pro', label: 'Gemini 2.5 Pro', note: 'Raciocínio e visão', hasVision: true, isFree: false },
    { id: 'deepseek/deepseek-r1', label: 'DeepSeek R1', note: 'Forte em lógica de código', hasVision: false, isFree: false },
    { id: 'qwen/qwen-2.5-coder-32b-instruct', label: 'Qwen 2.5 Coder 32B', note: 'Especialista em código', hasVision: false, isFree: false },
  ],
};

const BLOCKED_DEV_MODEL_PATTERNS = [
  // Voz / Áudio / Fala
  /(?:^|[-_/:.])(tts|stt|whisper|audio|voice|speech|transcribe|realtime|live|sonic|kokoro|eleven)(?:$|[-_/:.0-9])/i,
  // Imagem / Vídeo / Música
  /(?:^|[-_/:.])(image|imagen|dall-?e|veo|lyria|flux|stable-diffusion|sdxl|midjourney|ideogram|recraft|sora|wan|kling)(?:$|[-_/:.0-9])/i,
  // Embeddings / Moderação / Utilitários
  /(?:^|[-_/:.])(embed|embedding|moderation|rerank|guard|safety|bge|e5|aqa|learnlm|robotics|computer-use)(?:$|[-_/:.0-9])/i,
  // Modelos leves ("lite", "mini", "nano", "haiku") bloqueados no Dev
  /lite\b|flash-lite|-lite\b|_lite\b|\bmini\b|\bnano\b|\bhaiku\b/i,
];

const CODING_PREFERRED_PATTERNS =
  /(opus|sonnet|gpt-5|gpt-4\.1|gpt-4o|o1|o3|o4|gemini-helium|gemini-2\.5-pro|gemini-2\.5-flash|gemini-3|grok-4|grok-3|coder|coding|deepseek-r1|deepseek-chat|deepseek-v3|llama-3\.3-70b|llama-4-maverick|qwen.*(?:coder|32b|72b)|qwq|mistral-large|codestral)/i;

export function isBlockedDevModel(modelId: string): boolean {
  const id = String(modelId || '').trim().toLowerCase();
  if (!id) return true;
  if (BLOCKED_DEV_MODEL_PATTERNS.some((re) => re.test(id))) return true;
  if (id.includes('lite')) return true;
  return false;
}

export function isAllowedDevModel(modelId: string): boolean {
  return !isBlockedDevModel(modelId);
}

/**
 * Retorna a lista filtrada de modelos bons para programação de um provedor.
 * Combina a lista curada (`CURATED_DEV_MODELS`) com modelos reais disponíveis na chave do usuário,
 * sempre bloqueando voz, imagem, embedding e modelos "lite".
 */
export function getDevModelsForProvider(
  provider: ChatProviderId,
  availableModels: Array<{ id: string; name?: string; hasVision?: boolean; isFree?: boolean }> = []
): DevModelOption[] {
  const curated = (CURATED_DEV_MODELS[provider] || []).filter((m) => isAllowedDevModel(m.id));
  const seen = new Set<string>();
  const result: DevModelOption[] = [];

  const realMap = new Map<string, { id: string; name?: string; hasVision?: boolean; isFree?: boolean }>();
  for (const m of availableModels) {
    if (!m || typeof m.id !== 'string') continue;
    const cleanId = m.id.trim().replace(/^models\//, '');
    if (!cleanId || isBlockedDevModel(cleanId)) continue;
    realMap.set(cleanId.toLowerCase(), { ...m, id: cleanId });
  }

  // Se o provedor tem modelos carregados da API do usuário, prioriza os que realmente existem na chave
  if (realMap.size > 0) {
    for (const c of curated) {
      const match = realMap.get(c.id.toLowerCase());
      if (match && !seen.has(match.id.toLowerCase())) {
        seen.add(match.id.toLowerCase());
        result.push({
          id: match.id,
          label: c.label,
          note: c.note,
          hasVision: typeof match.hasVision === 'boolean' ? match.hasVision : c.hasVision,
          isFree: typeof match.isFree === 'boolean' ? match.isFree : c.isFree,
        });
      }
    }
    for (const m of realMap.values()) {
      const key = m.id.toLowerCase();
      if (seen.has(key)) continue;
      if (!CODING_PREFERRED_PATTERNS.test(m.id)) continue;
      seen.add(key);
      result.push({
        id: m.id,
        label: m.name && m.name.trim() ? m.name.trim() : m.id,
        hasVision: Boolean(m.hasVision),
        isFree: typeof m.isFree === 'boolean' ? m.isFree : provider === 'groq' || m.id.endsWith(':free'),
      });
    }
    if (result.length > 0) return result;
  }

  // Caso padrão: lista curada fácil de atualizar (para free_gemini ou antes de carregar lista paga)
  for (const c of curated) {
    const key = c.id.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(c);
    }
  }
  return result;
}

export function getDefaultDevModelForProvider(
  provider: ChatProviderId,
  availableModels: Array<{ id: string; name?: string; hasVision?: boolean }> = []
): DevModelSelection {
  const list = getDevModelsForProvider(provider, availableModels);
  const first = list[0];
  if (first) {
    return {
      provider,
      model: first.id,
      hasVision: first.hasVision,
    };
  }
  return {
    provider: 'free_gemini',
    model: 'gemini-helium',
    hasVision: true,
  };
}

export function loadDevModelSelection(): DevModelSelection {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { provider: 'free_gemini', model: 'gemini-helium', hasVision: true };
    }
    const raw = window.localStorage.getItem(DEV_MODEL_STORAGE_KEY);
    if (!raw) {
      return { provider: 'free_gemini', model: 'gemini-helium', hasVision: true };
    }
    const parsed = JSON.parse(raw) as Partial<DevModelSelection>;
    const validProviders: ChatProviderId[] = [
      'free_gemini',
      'openai',
      'anthropic',
      'xai',
      'groq',
      'openrouter',
    ];
    const provider = validProviders.includes(parsed.provider as ChatProviderId)
      ? (parsed.provider as ChatProviderId)
      : 'free_gemini';
    const model = typeof parsed.model === 'string' ? parsed.model.trim() : '';
    if (!model || !isAllowedDevModel(model)) {
      return getDefaultDevModelForProvider(provider);
    }
    return {
      provider,
      model,
      hasVision: typeof parsed.hasVision === 'boolean' ? parsed.hasVision : true,
    };
  } catch {
    return { provider: 'free_gemini', model: 'gemini-helium', hasVision: true };
  }
}

export function saveDevModelSelection(selection: DevModelSelection): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (!isAllowedDevModel(selection.model)) return;
    window.localStorage.setItem(DEV_MODEL_STORAGE_KEY, JSON.stringify(selection));
  } catch {
    // ignore storage quota errors
  }
}

export function isRateLimitOrQuotaError(message: string): boolean {
  const m = String(message || '').toLowerCase();
  return (
    /\b429\b/.test(m) ||
    m.includes('rate limit') ||
    m.includes('rate_limit') ||
    m.includes('resource_exhausted') ||
    m.includes('quota') ||
    m.includes('too many requests') ||
    m.includes('limite') ||
    m.includes('cota')
  );
}
