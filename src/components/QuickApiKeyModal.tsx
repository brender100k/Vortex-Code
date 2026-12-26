import React, { useEffect, useRef, useState } from 'react';
import { ExternalLink, Eye, EyeOff, KeyRound, Loader2, ShieldCheck, X } from 'lucide-react';
import type {
  ApiKeyProviderId,
  ChatProviderId,
  ProviderModelItem,
  ProviderVoiceItem,
} from '../types/vortex';
import { getOfficialApiKeyUrl, openExternalHttps } from '../lib/officialLinks';

interface QuickApiKeyModalProps {
  open: boolean;
  provider: ChatProviderId | null;
  modelName?: string;
  onClose: () => void;
  onSaveKey: (
    providerId: ApiKeyProviderId,
    apiKey: string,
    items: Array<ProviderModelItem | ProviderVoiceItem>
  ) => Promise<void>;
  onVerified: (
    provider: ChatProviderId,
    modelId: string | undefined,
    items: ProviderModelItem[]
  ) => void;
}

const PROVIDER_DISPLAY: Record<ChatProviderId, { name: string; apiProviderId: ApiKeyProviderId; placeholder: string }> = {
  free_gemini: {
    name: 'Google AI Studio (Gemini)',
    apiProviderId: 'gemini_voice',
    placeholder: 'AIza...',
  },
  openai: {
    name: 'OpenAI',
    apiProviderId: 'openai',
    placeholder: 'sk-...',
  },
  anthropic: {
    name: 'Claude (Anthropic)',
    apiProviderId: 'anthropic',
    placeholder: 'sk-ant-...',
  },
  xai: {
    name: 'Grok (xAI)',
    apiProviderId: 'xai',
    placeholder: 'xai-...',
  },
  groq: {
    name: 'Groq',
    apiProviderId: 'groq',
    placeholder: 'gsk_...',
  },
  openrouter: {
    name: 'OpenRouter',
    apiProviderId: 'openrouter',
    placeholder: 'sk-or-...',
  },
};

export const QuickApiKeyModal: React.FC<QuickApiKeyModalProps> = ({
  open,
  provider,
  modelName,
  onClose,
  onSaveKey,
  onVerified,
}) => {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [waitingBrowserReturn, setWaitingBrowserReturn] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) {
      setApiKeyInput('');
      setErrorMsg('');
      setSuccessMsg('');
      setShowKey(false);
      setWaitingBrowserReturn(false);
      return;
    }
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [open, provider]);

  useEffect(() => {
    if (!open) return;
    const handleFocus = () => {
      if (waitingBrowserReturn) {
        setWaitingBrowserReturn(false);
        window.setTimeout(() => inputRef.current?.focus(), 40);
      }
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [open, waitingBrowserReturn]);

  if (!open || !provider) return null;

  const meta = PROVIDER_DISPLAY[provider];
  const officialUrl = getOfficialApiKeyUrl(meta.apiProviderId);
  const isDesktop = Boolean(window.vortexDesktop?.isDesktop);

  const handleGetKey = async () => {
    setErrorMsg('');
    setWaitingBrowserReturn(true);
    const res = await openExternalHttps(officialUrl, { apiProviderId: meta.apiProviderId });
    if (!res.ok) {
      setWaitingBrowserReturn(false);
      setErrorMsg(res.error || 'Não foi possível abrir o endereço oficial no navegador.');
    }
  };

  const handleVerify = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanKey = apiKeyInput.trim();
    if (!cleanKey) {
      setErrorMsg('Cole sua chave de API antes de verificar.');
      inputRef.current?.focus();
      return;
    }
    setVerifying(true);
    setErrorMsg('');
    setSuccessMsg('');

    try {
      const verifyProviderId = provider === 'free_gemini' ? 'free_gemini' : meta.apiProviderId;
      let items: ProviderModelItem[] = [];

      if (provider === 'free_gemini' && isDesktop && window.vortexDesktop?.verifyAndSaveAiStudioKey) {
        const res = await window.vortexDesktop.verifyAndSaveAiStudioKey(cleanKey);
        if (!res.ok) {
          throw new Error(res.error || 'Chave Google AI Studio inválida.');
        }
        // Fetch live Gemini model list with free/paid labels right after verifying
        try {
          const listResp = await fetch('/api/providers/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ providerId: 'free_gemini', apiKey: cleanKey }),
          });
          const listData = (await listResp.json()) as { ok?: boolean; items?: ProviderModelItem[] };
          if (listData.ok && Array.isArray(listData.items)) {
            items = listData.items;
          }
        } catch {
          // keep verified key saved
        }
        if (window.vortexDesktop.saveProviderKey) {
          await window.vortexDesktop.saveProviderKey({
            providerId: 'free_gemini',
            apiKey: cleanKey,
            items,
          });
        }
        await onSaveKey('gemini_voice', cleanKey, items);
      } else {
        const resp = await fetch('/api/providers/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ providerId: verifyProviderId, apiKey: cleanKey }),
        });
        const data = (await resp.json()) as {
          ok?: boolean;
          error?: string;
          items?: ProviderModelItem[];
        };
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || 'Chave inválida ou sem permissão.');
        }
        items = Array.isArray(data.items) ? data.items : [];
        if (isDesktop && window.vortexDesktop?.saveProviderKey) {
          const encRes = await window.vortexDesktop.saveProviderKey({
            providerId: provider === 'free_gemini' ? 'free_gemini' : meta.apiProviderId,
            apiKey: cleanKey,
            items,
          });
          if (!encRes.ok) {
            throw new Error(encRes.error || 'Não foi possível criptografar e salvar a chave.');
          }
        }
        await onSaveKey(meta.apiProviderId, cleanKey, items);
      }

      setSuccessMsg(
        isDesktop
          ? 'Chave válida e salva criptografada neste computador.'
          : 'Chave válida e pronta para uso.'
      );
      window.setTimeout(() => {
        onVerified(provider, modelName, items);
        onClose();
      }, 350);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao verificar a chave.');
    } finally {
      setVerifying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-[#2C303A] bg-[#15171B] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#E53935]/40 bg-[#E53935]/12 text-[#F87171]">
              <KeyRound className="h-4.5 w-4.5" />
            </div>
            <div>
              <h3 className="font-display text-sm font-semibold text-white">
                Chave necessária: {meta.name}
              </h3>
              <p className="text-[11px] text-[#8E96A4]">
                {modelName
                  ? `Cole sua chave para usar ${modelName}.`
                  : 'Cole sua chave para liberar os modelos deste provedor.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[#7E8794] transition-colors hover:bg-[#23262E] hover:text-white"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleVerify} className="mt-4 space-y-3">
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[#C8CDD6]">
              API Key ({meta.name})
            </label>
            <div className="relative flex items-center">
              <input
                ref={inputRef}
                type={showKey ? 'text' : 'password'}
                value={apiKeyInput}
                onChange={(e) => {
                  setApiKeyInput(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder={meta.placeholder}
                autoComplete="off"
                spellCheck={false}
                className="w-full rounded-xl border border-[#2C303A] bg-[#0F1012] py-2.5 pl-3.5 pr-10 font-mono text-xs text-white placeholder-[#59616E] outline-none transition-colors focus:border-[#E53935]"
              />
              <button
                type="button"
                onClick={() => setShowKey((v) => !v)}
                className="absolute right-2.5 rounded p-1 text-[#7E8794] hover:text-white"
                aria-label={showKey ? 'Ocultar chave' : 'Mostrar chave'}
              >
                {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            {waitingBrowserReturn && (
              <p className="mt-1.5 text-[11px] text-[#93C5FD]">
                Abriu no seu navegador padrão. Copie a chave e volte aqui para colar e verificar.
              </p>
            )}
          </div>

          {errorMsg && (
            <div className="rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-200">
              {errorMsg}
            </div>
          )}
          {successMsg && (
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => void handleGetKey()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#2E333E] bg-[#1C1F26] px-3.5 py-2 text-xs font-medium text-[#E4E7EC] transition-colors hover:border-[#414756] hover:text-white"
            >
              <span>Get Key</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl px-3 py-2 text-xs font-medium text-[#8E96A4] transition-colors hover:bg-[#23262E] hover:text-white"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={verifying}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#E53935] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#D32F2F] disabled:opacity-60"
              >
                {verifying ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                <span>Verificar</span>
              </button>
            </div>
          </div>

          <p className="pt-1 text-[11px] leading-relaxed text-[#7E8794]">
            {isDesktop
              ? 'Sua chave é salva criptografada localmente (uma por provedor). Links oficiais abrem sempre no seu navegador padrão em https://.'
              : 'Links oficiais abrem em nova aba com https://. A chave é verificada diretamente no provedor.'}
          </p>
        </form>
      </div>
    </div>
  );
};
