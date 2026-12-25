// @vitest-environment jsdom

import { User } from '@kromatv/client/accounts';
import { KitProvider } from '@kromatv/ui/kit';
import { createInputTestHost } from '@kromatv/ui/testing';
import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { AiScreen } from '#admin/features/ai/ai.component';
import { answeringClient, ConsoleStage } from '#admin/shared/platform/console.fixture';

afterEach(cleanup);

const inputHost = createInputTestHost();

function account(permissions: string[]) {
  return User.parse({
    id: 'u-0',
    email: 'owner@example.test',
    username: 'owner',
    permissions,
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  });
}

const OWNER = account(['settings.manage']);
const KEYBOARD = { entry: { physicalKeyboard: true } };

const OLLAMA = {
  id: 'p-ollama',
  name: 'Local Ollama',
  provider: 'openai',
  baseUrl: 'http://localhost:11434/v1',
  model: 'qwen2.5:1.5b-instruct',
  spareModel: '',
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

const HELD = { enabled: true, defaultId: 'p-claude', providers: [OLLAMA, CLAUDE] };
const NONE = { enabled: false, defaultId: '', providers: [] };

interface Stage {
  answers?: Readonly<Record<string, unknown>>;
  user?: User;
}

function ai({ answers = {}, user = OWNER }: Stage = {}) {
  const heard: string[] = [];
  const client = answeringClient({ 'GET /admin/llm': HELD, ...answers }, heard);
  inputHost.render(
    <ConsoleStage client={client} user={user}>
      <KitProvider config={KEYBOARD}>
        <AiScreen />
      </KitProvider>
    </ConsoleStage>,
  );
  return heard;
}

function recorder(reply: unknown = {}) {
  const sent: unknown[] = [];
  const answer = (body: unknown) => {
    sent.push(body);
    return reply;
  };
  return { sent, answer };
}

function press(name: string | RegExp) {
  inputHost.clearPressGuard();
  fireEvent.click(screen.getAllByRole('button', { name }).at(-1) ?? document.body);
}

function choose(field: RegExp, name: string) {
  inputHost.clearPressGuard();
  fireEvent.click(screen.getByRole('combobox', { name: field }));
  inputHost.clearPressGuard();
  fireEvent.click(screen.getByRole('option', { name }));
}

async function open(name: string) {
  await screen.findByText(name);
  press(name);
}

describe('the AI settings', () => {
  it('lists the providers the server holds, the default marked, each with its model and host', async () => {
    ai();

    expect(await screen.findByText('Claude')).toBeTruthy();
    expect(screen.getByText('Local Ollama')).toBeTruthy();
    expect(screen.getByText('Default')).toBeTruthy();
    expect(screen.getByText('claude-haiku-4-5 · api.anthropic.com')).toBeTruthy();
    expect(screen.getByText('qwen2.5:1.5b-instruct · localhost:11434')).toBeTruthy();
    expect(screen.getByRole('switch', { name: 'Enable AI', checked: true })).toBeTruthy();
  });

  it('shows an account that may not change the settings that it has no access, and asks nothing', () => {
    const heard = ai({ user: account([]) });

    expect(screen.getByText('Access denied')).toBeTruthy();
    expect(heard).toEqual([]);
  });

  it('turns the AI off', async () => {
    ai();
    const enable = await screen.findByRole('switch', { name: 'Enable AI' });

    inputHost.clearPressGuard();
    fireEvent.click(enable);

    expect(screen.getByRole('switch', { name: 'Enable AI', checked: false })).toBeTruthy();
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
  });

  it('offers a first provider when there is none, opens it and makes it the default', async () => {
    ai({ answers: { 'GET /admin/llm': NONE } });

    expect(await screen.findByText('No providers yet')).toBeTruthy();
    expect(screen.getByText('Add one to turn on the AI features.')).toBeTruthy();
    press('Add provider');

    expect(screen.getByRole('dialog', { name: 'Untitled provider' })).toBeTruthy();
    expect(screen.getByText('Default')).toBeTruthy();
    expect(screen.getByPlaceholderText('e.g. Local Ollama')).toBeTruthy();
  });
});

describe('testing a provider', () => {
  it('sends its id, so the server uses the key it stores, and says what came back', async () => {
    const test = recorder({ ok: true, message: 'Answered in 120 ms' });
    ai({ answers: { 'POST /admin/llm/test': test.answer } });
    await open('Claude');

    press('Test connection');

    expect(await screen.findByText('Answered in 120 ms')).toBeTruthy();
    expect(test.sent).toEqual([
      { id: 'p-claude', provider: 'anthropic', baseUrl: '', model: 'claude-haiku-4-5' },
    ]);
  });

  it('says it failed when the server cannot be reached', async () => {
    ai({ answers: { 'POST /admin/llm/test': new Response(null, { status: 502 }) } });
    await open('Claude');

    press('Test connection');

    expect(await screen.findByText('Error')).toBeTruthy();
  });

  it('lists the models the provider offers', async () => {
    ai({ answers: { 'POST /admin/llm/models': { models: ['llama3.2', 'qwen2.5:7b'] } } });
    await open('Local Ollama');

    press('Load models');

    expect(await screen.findByText('2 models available')).toBeTruthy();
  });

  it('says what the provider answered when it lists no model', async () => {
    ai({ answers: { 'POST /admin/llm/models': { models: [], error: 'Unauthorized' } } });
    await open('Local Ollama');

    press('Load models');

    expect(await screen.findByText('Unauthorized')).toBeTruthy();
  });
});

const MODELS = { 'POST /admin/llm/models': { models: ['llama3.2', 'qwen2.5:7b'] } };
const { hasApiKey: _ollamaHeld, ...OLLAMA_SENT } = OLLAMA;
const { hasApiKey: _claudeHeld, ...CLAUDE_SENT } = CLAUDE;

function saving(answers: Readonly<Record<string, unknown>> = {}) {
  const save = recorder();
  const heard = ai({ answers: { 'PUT /admin/llm': save.answer, ...answers } });
  return { sent: save.sent, heard };
}

function savedInDialog() {
  return screen.findByRole('button', { name: 'Saved' });
}

describe('saving the AI settings', () => {
  it('sends the model picked from the list the provider offers, then reads the settings back', async () => {
    const { sent, heard } = saving(MODELS);
    await open('Local Ollama');
    press('Load models');
    await screen.findByText('2 models available');

    fireEvent.change(screen.getByRole('combobox', { name: 'Model' }), {
      target: { value: 'llama' },
    });
    inputHost.clearPressGuard();
    fireEvent.click(screen.getByRole('option', { name: 'llama3.2' }));
    press('Save');

    expect(await savedInDialog()).toBeTruthy();
    expect(sent).toEqual([
      {
        enabled: true,
        defaultIndex: 1,
        providers: [{ ...OLLAMA_SENT, model: 'llama3.2' }, CLAUDE_SENT],
      },
    ]);
    expect(heard.filter((said) => said === 'GET /admin/llm')).toHaveLength(2);
  });

  it('points a provider switched to OpenRouter at OpenRouter', async () => {
    const { sent } = saving();
    await open('Local Ollama');

    choose(/^Provider/, 'OpenRouter');
    press('Save');

    await savedInDialog();
    expect(sent[0]).toMatchObject({
      providers: [{ provider: 'openrouter', baseUrl: 'https://openrouter.ai/api/v1' }, CLAUDE_SENT],
    });
  });

  it('sends the spare model picked from the same list', async () => {
    const { sent } = saving(MODELS);
    await open('Local Ollama');
    press('Load models');
    await screen.findByText('2 models available');

    fireEvent.change(screen.getByRole('combobox', { name: /^Spare model/ }), {
      target: { value: 'llama' },
    });
    inputHost.clearPressGuard();
    fireEvent.click(screen.getByRole('option', { name: 'llama3.2' }));
    press('Save');

    await savedInDialog();
    expect(sent[0]).toMatchObject({
      providers: [{ model: OLLAMA.model, spareModel: 'llama3.2' }, CLAUDE_SENT],
    });
  });

  it('says that other free models take over only where a kind has free ones', async () => {
    const onlyFreeOnes = /only if yours is free/;
    ai();
    await open('Local Ollama');
    const before = screen.queryByText(onlyFreeOnes);

    choose(/^Provider/, 'OpenRouter');

    expect(before).toBeNull();
    expect(screen.getByText(onlyFreeOnes)).toBeTruthy();
  });

  it('makes another provider the default', async () => {
    const { sent } = saving();
    await open('Local Ollama');

    press('Set as default');
    press('Save');

    await savedInDialog();
    expect(sent[0]).toMatchObject({ defaultIndex: 0 });
  });

  it('keeps what was typed when the form is closed, and saves it from the page', async () => {
    const { sent } = saving();
    await open('Local Ollama');

    fireEvent.change(screen.getByPlaceholderText('e.g. Local Ollama'), {
      target: { value: 'At home' },
    });
    press('Close');

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Unsaved changes')).toBeTruthy();
    press('Save');
    await screen.findByText('Saved');
    expect(sent[0]).toMatchObject({ providers: [{ name: 'At home' }, CLAUDE_SENT] });
  });

  it('keeps the form of a new provider open once the server gave it an id', async () => {
    const held = [NONE, { ...HELD, providers: [OLLAMA] }];
    saving({ 'GET /admin/llm': () => held.shift() });
    await screen.findByText('No providers yet');
    press('Add provider');
    fireEvent.change(screen.getByPlaceholderText('e.g. Local Ollama'), {
      target: { value: 'Local Ollama' },
    });

    press('Save');

    expect(await savedInDialog()).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Local Ollama' })).toBeTruthy();
  });

  it('hands the default to the provider left when the default is removed', async () => {
    const { sent } = saving();
    await open('Claude');

    press('Remove');

    expect(screen.queryByText('Claude')).toBeNull();
    expect(screen.getByText('Default')).toBeTruthy();
    press('Save');
    await screen.findByText('Saved');
    expect(sent).toEqual([{ enabled: true, defaultIndex: 0, providers: [OLLAMA_SENT] }]);
  });

  it('sends a provider just added with no id, for the server to give it one', async () => {
    const { sent } = saving({ 'GET /admin/llm': NONE });
    await screen.findByText('No providers yet');
    press('Add provider');

    fireEvent.change(screen.getByPlaceholderText('e.g. Local Ollama'), {
      target: { value: 'Local Ollama' },
    });
    press('Save');

    await screen.findByText('Saved');
    expect(sent).toEqual([
      {
        enabled: false,
        defaultIndex: 0,
        providers: [
          {
            id: '',
            name: 'Local Ollama',
            provider: 'openai',
            baseUrl: '',
            model: '',
            spareModel: '',
            temperature: 0.7,
            maxTokens: 900,
            reasoning: false,
          },
        ],
      },
    ]);
  });

  it('says so when the server refuses the save', async () => {
    ai({ answers: { 'PUT /admin/llm': new Response(null, { status: 500 }) } });
    await open('Local Ollama');

    press('Set as default');
    press('Save');

    const form = within(screen.getByRole('dialog', { name: 'Local Ollama' }));
    expect(await form.findByText("Couldn't save")).toBeTruthy();
    expect(form.getByRole('button', { name: 'Save' })).toBeTruthy();
  });
});
