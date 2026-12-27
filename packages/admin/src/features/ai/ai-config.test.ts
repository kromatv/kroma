import { LlmAdminConfig } from '@kromatv/client/llm';
import { describe, expect, it } from 'vitest';
import {
  emptyProvider,
  probeBody,
  saveBody,
  toConfig,
  withoutProvider,
  withPatch,
  withProvider,
} from '#admin/features/ai/ai-config';

const OLLAMA = {
  id: 'p-ollama',
  name: 'Local Ollama',
  provider: 'openai',
  baseUrl: 'http://localhost:11434/v1',
  model: 'qwen2.5:1.5b-instruct',
  hasApiKey: false,
  temperature: 0.7,
  maxTokens: 900,
  reasoning: false,
};

const CLAUDE = {
  ...OLLAMA,
  id: 'p-claude',
  name: 'Claude',
  provider: 'anthropic',
  baseUrl: '',
  model: 'claude-haiku-4-5',
  hasApiKey: true,
};

function loaded(defaultId = 'p-claude') {
  return toConfig(LlmAdminConfig.parse({ enabled: true, defaultId, providers: [OLLAMA, CLAUDE] }));
}

describe('the AI settings as the page edits them', () => {
  it('reads a server that knows no spare model as one with none chosen', () => {
    expect(loaded().providers.map((p) => p.spareModel)).toEqual(['', '']);
  });

  it('starts from the server with no key typed and the server default chosen', () => {
    const config = loaded();

    expect(config.enabled).toBe(true);
    expect(config.providers.map((p) => p.key)).toEqual(['provider-p-ollama', 'provider-p-claude']);
    expect(config.providers.every((p) => p.apiKey === '')).toBe(true);
    expect(config.defaultKey).toBe('provider-p-claude');
  });

  it('falls back to the first provider when the server names no default it holds', () => {
    expect(loaded('p-gone').defaultKey).toBe('provider-p-ollama');
  });

  it('makes the first provider added the default, and leaves the default alone after', () => {
    const none = toConfig(LlmAdminConfig.parse({ enabled: false, defaultId: '', providers: [] }));

    const one = withProvider(none, emptyProvider('draft-0'));
    const two = withProvider(one, emptyProvider('draft-1'));

    expect(one.defaultKey).toBe('draft-0');
    expect(two.defaultKey).toBe('draft-0');
    expect(two.providers.map((p) => p.key)).toEqual(['draft-0', 'draft-1']);
  });

  it('hands the default to the first provider left when the default is removed', () => {
    const config = withoutProvider(loaded(), 'provider-p-claude');

    expect(config.providers.map((p) => p.key)).toEqual(['provider-p-ollama']);
    expect(config.defaultKey).toBe('provider-p-ollama');
  });

  it('has no default once the last provider is removed', () => {
    const lone = withoutProvider(loaded(), 'provider-p-ollama');

    expect(withoutProvider(lone, 'provider-p-claude').defaultKey).toBe('');
  });

  it('keeps the default when another provider is removed', () => {
    expect(withoutProvider(loaded(), 'provider-p-ollama').defaultKey).toBe('provider-p-claude');
  });

  it('changes the fields of one provider only', () => {
    const config = withPatch(loaded(), 'provider-p-ollama', { model: 'llama3.2' });

    expect(config.providers.map((p) => p.model)).toEqual(['llama3.2', 'claude-haiku-4-5']);
  });
});

describe('what the page sends the server', () => {
  it('names the default by its place and leaves out a key nobody typed', () => {
    const typed = withPatch(loaded(), 'provider-p-ollama', { apiKey: 'sk-new' });

    const body = saveBody(withProvider(typed, emptyProvider('draft-0')));

    expect(body.defaultIndex).toBe(1);
    expect(body.providers[0]).toMatchObject({ id: 'p-ollama', apiKey: 'sk-new' });
    expect(body.providers[1]).not.toHaveProperty('apiKey');
    expect(body.providers[1]).not.toHaveProperty('hasApiKey');
    expect(body.providers[2]).toMatchObject({ id: '', provider: 'openai', maxTokens: 900 });
  });

  it('sends the first provider as the default when none is chosen', () => {
    const none = { enabled: true, defaultKey: '', providers: [emptyProvider('draft-0')] };

    expect(saveBody(none).defaultIndex).toBe(0);
  });

  it('tests a saved provider by its id, so the server can use the stored key', () => {
    expect(probeBody(loaded().providers[1] ?? emptyProvider('x'))).toEqual({
      id: 'p-claude',
      provider: 'anthropic',
      baseUrl: '',
      model: 'claude-haiku-4-5',
    });
  });

  it('tests a new provider with the key typed and no id', () => {
    const typed = { ...emptyProvider('draft-0'), apiKey: 'sk-typed', model: 'gpt-4o-mini' };

    expect(probeBody(typed)).toEqual({
      provider: 'openai',
      baseUrl: '',
      model: 'gpt-4o-mini',
      apiKey: 'sk-typed',
    });
  });
});
