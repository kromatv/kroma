import type { LlmProviderId } from '@kromatv/client/llm';
import type { MessageKey } from '@kromatv/i18n';

/** One provider as the form holds it. `apiKey` is what was typed, blank to
 *  keep the stored secret, which `hasApiKey` says the server holds. `id` is
 *  blank until the server mints one on the first save. */
export type ProviderForm = {
  id: LlmProviderId | '';
  name: string;
  provider: string;
  baseUrl: string;
  model: string;
  spareModel: string;
  apiKey: string;
  hasApiKey: boolean;
  temperature: number;
  maxTokens: number;
  reasoning: boolean;
};

/** The kinds of provider the server speaks to, in the order they are offered. */
export const PROVIDER_KINDS: readonly { value: string; labelKey: MessageKey }[] = [
  { value: 'openai', labelKey: 'admin.aiProviderOpenai' },
  { value: 'openrouter', labelKey: 'admin.aiProviderOpenrouter' },
  { value: 'anthropic', labelKey: 'admin.aiProviderAnthropic' },
];

/** The base URL a kind starts with when it is picked. */
export const PROVIDER_BASE: Record<string, string> = {
  openrouter: 'https://openrouter.ai/api/v1',
  anthropic: '',
  openai: '',
};

/** The hint under the base URL of a kind that has a default endpoint. */
export const BASE_HINT_KEY: Record<string, MessageKey> = {
  anthropic: 'admin.aiBaseUrlAnthropic',
  openrouter: 'admin.aiBaseUrlOpenrouter',
};

/** The hint under the spare model of a kind that has free models. */
export const SPARE_HINT_KEY: Record<string, MessageKey> = {
  openrouter: 'admin.aiSpareModelHintOpenrouter',
};

/** An example model for a kind, shown in an empty model field. */
export const MODEL_PLACEHOLDER: Record<string, string> = {
  anthropic: 'claude-haiku-4-5',
  openrouter: 'qwen/qwen-2.5-7b-instruct',
};

/** Which fields a kind asks for, and where the form puts them. */
export type Spec = {
  baseUrl: 'required' | 'advanced';
  apiKey: 'required' | 'optional';
  temperature: boolean;
  reasoningHint: MessageKey | null;
};

/** The fields of an OpenAI-compatible server, and of any kind not listed. */
export const SPEC_OPENAI: Spec = {
  baseUrl: 'required',
  apiKey: 'optional',
  temperature: true,
  reasoningHint: null,
};

/** The fields each kind asks for. */
export const SPEC: Record<string, Spec> = {
  openai: SPEC_OPENAI,
  openrouter: {
    baseUrl: 'advanced',
    apiKey: 'required',
    temperature: true,
    reasoningHint: 'admin.aiReasoningHintOpenrouter',
  },
  anthropic: {
    baseUrl: 'advanced',
    apiKey: 'required',
    temperature: false,
    reasoningHint: 'admin.aiReasoningHintAnthropic',
  },
};

/** The host a provider is reached on, as its card shows it: Anthropic's own
 *  when an Anthropic provider has no base URL, nothing for another kind. */
export function hostOf({ baseUrl, provider }: Pick<ProviderForm, 'baseUrl' | 'provider'>): string {
  if (!baseUrl) {
    return provider === 'anthropic' ? 'api.anthropic.com' : '';
  }
  try {
    return new URL(baseUrl).host;
  } catch {
    return baseUrl;
  }
}

/** What the last test or model list said about a provider, if anything. */
export type Probe = { ok: boolean; text: string } | null;

/** What a provider's card is waiting on. */
export type Busy = 'idle' | 'test' | 'models';
