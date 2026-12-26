import type { ApiKeyProviderId } from '../types/vortex';

export const OFFICIAL_API_KEY_URLS: Record<ApiKeyProviderId, string> = {
  openai: 'https://platform.openai.com/api-keys',
  xai: 'https://console.x.ai/',
  anthropic: 'https://console.anthropic.com/settings/keys',
  groq: 'https://console.groq.com/keys',
  openrouter: 'https://openrouter.ai/keys',
  cartesia: 'https://play.cartesia.ai/keys',
  elevenlabs: 'https://elevenlabs.io/app/settings/api-keys',
  gemini_voice: 'https://aistudio.google.com/apikey',
};

export const OFFICIAL_API_HOSTNAMES: Record<ApiKeyProviderId, string[]> = {
  openai: ['platform.openai.com'],
  xai: ['console.x.ai'],
  anthropic: ['console.anthropic.com'],
  groq: ['console.groq.com'],
  openrouter: ['openrouter.ai'],
  cartesia: ['play.cartesia.ai'],
  elevenlabs: ['elevenlabs.io'],
  gemini_voice: ['aistudio.google.com'],
};

export function isOfficialApiKeyUrl(
  rawUrl: string,
  providerId?: ApiKeyProviderId
): boolean {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    if (parsed.protocol !== 'https:') return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();

    if (providerId) {
      const allowedHosts = OFFICIAL_API_HOSTNAMES[providerId] || [];
      return allowedHosts.includes(host) && OFFICIAL_API_KEY_URLS[providerId].startsWith(`https://${host}`);
    }

    return Object.values(OFFICIAL_API_HOSTNAMES).some((hosts) => hosts.includes(host));
  } catch {
    return false;
  }
}

export function getOfficialApiKeyUrl(providerId: ApiKeyProviderId): string {
  return OFFICIAL_API_KEY_URLS[providerId];
}

export function isHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(String(rawUrl || '').trim());
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export async function openExternalHttps(
  rawUrl: string,
  options?: { apiProviderId?: ApiKeyProviderId }
): Promise<{ ok: boolean; error?: string }> {
  const candidate = String(rawUrl || '').trim();
  if (!isHttpsUrl(candidate)) {
    return { ok: false, error: 'Apenas endereços https:// oficiais são permitidos.' };
  }
  if (options?.apiProviderId && !isOfficialApiKeyUrl(candidate, options.apiProviderId)) {
    return { ok: false, error: 'Endereço não corresponde ao site oficial deste provedor.' };
  }
  const desktop = typeof window !== 'undefined' ? window.vortexDesktop : undefined;
  if (desktop?.isDesktop && desktop.openExternal) {
    return desktop.openExternal(candidate, options);
  }
  try {
    window.open(candidate, '_blank', 'noopener,noreferrer');
    return { ok: true };
  } catch {
    return { ok: false, error: 'Não foi possível abrir o link no navegador.' };
  }
}
