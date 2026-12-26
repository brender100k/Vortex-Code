import React, { useMemo } from 'react';
import { Code2 } from 'lucide-react';
import type { ApiKeyProviderId, ApiKeyRecord, ChatProviderId } from '../types/vortex';
import {
  getDevModelsForProvider,
  type DevModelSelection,
} from '../lib/devModels';

interface DevModelSelectorProps {
  selection: DevModelSelection;
  apiKeys: Partial<Record<ApiKeyProviderId, ApiKeyRecord>>;
  hasDesktopGeminiKey?: boolean;
  label?: string;
  onChange: (next: DevModelSelection) => void;
  onMissingKey?: (provider: ChatProviderId, modelId: string, modelLabel: string, hasVision: boolean) => void;
}

const PROVIDER_LABELS: Record<ChatProviderId, string> = {
  free_gemini: 'Google AI Studio',
  openai: 'OpenAI',
  anthropic: 'Claude',
  xai: 'xAI',
  groq: 'Groq',
  openrouter: 'OpenRouter',
};

const ALL_CHAT_PROVIDERS: ChatProviderId[] = [
  'free_gemini',
  'openai',
  'anthropic',
  'xai',
  'groq',
  'openrouter',
];

export const DevModelSelector: React.FC<DevModelSelectorProps> = ({
  selection,
  apiKeys,
  hasDesktopGeminiKey = true,
  label = 'Modelo Dev',
  onChange,
  onMissingKey,
}) => {
  const isDesktop = typeof window !== 'undefined' && Boolean(window.vortexDesktop?.isDesktop);

  const hasProviderKey = (provider: ChatProviderId): boolean => {
    if (provider === 'free_gemini') {
      if (!isDesktop) return true;
      return Boolean(hasDesktopGeminiKey || apiKeys.gemini_voice?.apiKey);
    }
    return Boolean(apiKeys[provider]?.apiKey);
  };

  const options = useMemo(() => {
    const groups: Array<{
      provider: ChatProviderId;
      providerLabel: string;
      hasKey: boolean;
      models: Array<{ id: string; label: string; hasVision: boolean; isFree?: boolean }>;
    }> = [];

    for (const provider of ALL_CHAT_PROVIDERS) {
      const hasKey = hasProviderKey(provider);
      const keyItems =
        provider === 'free_gemini'
          ? ((apiKeys.gemini_voice?.items as Array<{
              id: string;
              name?: string;
              hasVision?: boolean;
              isFree?: boolean;
            }>) || [])
          : ((apiKeys[provider]?.items as Array<{
              id: string;
              name?: string;
              hasVision?: boolean;
              isFree?: boolean;
            }>) || []);
      const models = getDevModelsForProvider(provider, keyItems);
      if (models.length > 0) {
        groups.push({
          provider,
          providerLabel: hasKey ? PROVIDER_LABELS[provider] : `${PROVIDER_LABELS[provider]} (sem chave)`,
          hasKey,
          models,
        });
      }
    }
    return groups;
  }, [apiKeys, hasDesktopGeminiKey, isDesktop]);

  const currentValue = `${selection.provider}::${selection.model}`;
  const valueExists = options.some((g) =>
    g.models.some((m) => `${g.provider}::${m.id}` === currentValue)
  );

  const handleSelectChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const raw = e.target.value;
    const sep = raw.indexOf('::');
    if (sep <= 0) return;
    const provider = raw.slice(0, sep) as ChatProviderId;
    const modelId = raw.slice(sep + 2);
    const group = options.find((g) => g.provider === provider);
    const found = group?.models.find((m) => m.id === modelId);
    if (!found) return;
    if (!group?.hasKey && onMissingKey) {
      onMissingKey(provider, found.id, found.label, found.hasVision);
      return;
    }
    onChange({
      provider,
      model: found.id,
      hasVision: found.hasVision,
    });
  };

  return (
    <label
      className="inline-flex items-center gap-1.5 rounded-lg border border-[#2A2E38] bg-[#16171A] px-2 py-1 text-[11px] text-[#9AA2AE] shrink-0"
      title="Lista exclusiva de modelos de programação da aba Dev (separada do Chat). Voz, imagem e lite são bloqueados."
    >
      <Code2 className="h-3.5 w-3.5 text-[#E53935] shrink-0" />
      <span className="hidden xl:inline text-[#7E8794]">{label}:</span>
      <select
        value={valueExists ? currentValue : options[0] ? `${options[0].provider}::${options[0].models[0].id}` : currentValue}
        onChange={handleSelectChange}
        aria-label={label}
        className="max-w-[205px] cursor-pointer bg-transparent pr-1 text-[11px] font-medium text-[#E4E7EC] outline-none"
      >
        {options.map((group) => (
          <optgroup
            key={group.provider}
            label={group.providerLabel}
            className="bg-[#16171A] text-[#9AA2AE]"
          >
            {group.models.map((m) => {
              const priceLabel = m.isFree === true ? 'Grátis' : m.isFree === false ? 'Pago' : '';
              return (
                <option
                  key={`${group.provider}::${m.id}`}
                  value={`${group.provider}::${m.id}`}
                  className="bg-[#16171A] text-[#E4E7EC]"
                >
                  {m.label}{priceLabel ? ` · ${priceLabel}` : ''}
                </option>
              );
            })}
          </optgroup>
        ))}
      </select>
    </label>
  );
};
