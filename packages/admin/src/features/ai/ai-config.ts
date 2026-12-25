import type {
  LlmAdminConfig,
  LlmProbe,
  LlmProviderInput,
  LlmProviderView,
  LlmSave,
} from '@kromatv/client/llm';
import type { ProviderForm } from '#admin/features/ai/ai-provider-spec';

/** A provider in the form, with `key`, the handle the page knows it by until
 *  the server gives it an id. */
export type ProviderRow = ProviderForm & { key: string };

/** The AI settings as the page edits them. */
export interface AiConfig {
  enabled: boolean;
  defaultKey: string;
  providers: ProviderRow[];
}

/** A provider just added, with nothing typed yet. */
export function emptyProvider(key: string): ProviderRow {
  return {
    key,
    id: '',
    name: '',
    provider: 'openai',
    baseUrl: '',
    model: '',
    spareModel: '',
    apiKey: '',
    hasApiKey: false,
    temperature: 0.7,
    maxTokens: 900,
    reasoning: false,
  };
}

function rowOf(view: LlmProviderView): ProviderRow {
  return { ...view, key: `provider-${view.id}`, apiKey: '' };
}

function inputOf(row: ProviderRow): LlmProviderInput {
  const input = {
    id: row.id,
    name: row.name,
    provider: row.provider,
    baseUrl: row.baseUrl,
    model: row.model,
    spareModel: row.spareModel,
    temperature: row.temperature,
    maxTokens: row.maxTokens,
    reasoning: row.reasoning,
  };
  return row.apiKey ? { ...input, apiKey: row.apiKey } : input;
}

/** The server's settings as the form starts them: no key typed, and the
 *  default named by its key, the first provider when the server names none. */
export function toConfig(config: LlmAdminConfig): AiConfig {
  const providers = config.providers.map((view) => rowOf(view));
  const chosen = providers.find((p) => p.id === config.defaultId) ?? providers[0];
  return { enabled: config.enabled, defaultKey: chosen?.key ?? '', providers };
}

/** The settings with a provider added, which is the default when it is the
 *  only one. */
export function withProvider(config: AiConfig, added: ProviderRow): AiConfig {
  const first = config.providers.length === 0;
  return {
    ...config,
    providers: [...config.providers, added],
    defaultKey: first ? added.key : config.defaultKey,
  };
}

/** The settings without a provider. Removing the default makes the first one
 *  left the default. */
export function withoutProvider(config: AiConfig, key: string): AiConfig {
  const rest = config.providers.filter((p) => p.key !== key);
  const defaultKey = config.defaultKey === key ? (rest[0]?.key ?? '') : config.defaultKey;
  return { ...config, providers: rest, defaultKey };
}

/** What the server is sent on save. The default goes by its place in the
 *  list, since a provider just added has no id yet, and a key left blank is
 *  left out so the server keeps the stored one. */
export function saveBody(config: AiConfig): LlmSave {
  const defaultIndex = Math.max(
    0,
    config.providers.findIndex((p) => p.key === config.defaultKey),
  );
  return {
    enabled: config.enabled,
    defaultIndex,
    providers: config.providers.map((row) => inputOf(row)),
  };
}

function patched(row: ProviderRow, key: string, patch: Partial<ProviderForm>): ProviderRow {
  return row.key === key ? { ...row, ...patch } : row;
}

/** The settings with one provider's fields changed. */
export function withPatch(config: AiConfig, key: string, patch: Partial<ProviderForm>): AiConfig {
  return { ...config, providers: config.providers.map((row) => patched(row, key, patch)) };
}

/** What a test or a model list sends for a provider as it stands in the form.
 *  Its id lets the server fall back to the stored key when none is typed. */
export function probeBody(form: ProviderForm): LlmProbe {
  const probe: LlmProbe = { provider: form.provider, baseUrl: form.baseUrl, model: form.model };
  if (form.id) {
    probe.id = form.id;
  }
  if (form.apiKey) {
    probe.apiKey = form.apiKey;
  }
  return probe;
}
