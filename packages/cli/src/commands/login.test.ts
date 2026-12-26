import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@clack/prompts', () => ({
  intro: vi.fn(),
  outro: vi.fn(),
  log: { message: vi.fn() },
  text: vi.fn(async () => 'typed@kroma.test'),
  password: vi.fn(async () => 'typed-password'),
  isCancel: (v: unknown) => typeof v === 'symbol',
}));

vi.mock('../open-browser', () => ({ openBrowser: vi.fn() }));

import * as prompts from '@clack/prompts';
import { openBrowser } from '../open-browser';
import { loginCommand } from './login';

let config: string;
const requests: { url: string; body: unknown }[] = [];

function stubLogin(status: number, body: unknown) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      requests.push({ url, body: JSON.parse(typeof init?.body === 'string' ? init.body : '') });
      return new Response(JSON.stringify(body), { status });
    }),
  );
}

function approving(user: { email?: string }) {
  const answers = [
    { code: '4821', secret: 'secret-1', expiresInSec: 300, authorizeUrl: null },
    { status: 'authorized', token: 'code-token', user },
  ];
  const fetch = async () => new Response(JSON.stringify(answers.shift()));
  return { fetch, sleep: async () => undefined };
}

beforeEach(() => {
  const dir = mkdtempSync(join(tmpdir(), 'kroma-login-'));
  config = join(dir, 'cli.json');
  requests.length = 0;
  vi.stubEnv('KROMA_CLI_CONFIG', config);
  vi.stubEnv('KROMA_SERVER', '');
  vi.stubEnv('KROMA_EMAIL', '');
  vi.stubEnv('KROMA_PASSWORD', '');
});

describe('loginCommand', () => {
  it('signs in with the flags and keeps the token under the server it was minted by', async () => {
    stubLogin(200, { token: 'session-token', user: { email: 'max@kroma.test' } });

    const code = await loginCommand({
      server: 'kroma.local:4040/',
      email: 'max@kroma.test',
      password: 'secret',
    });

    expect(code).toBe(0);
    expect(requests[0]?.url).toBe('http://kroma.local:4040/api/auth/login');
    expect(requests[0]?.body).toEqual({ email: 'max@kroma.test', password: 'secret' });
    expect(JSON.parse(readFileSync(config, 'utf8'))).toEqual({
      servers: { 'http://kroma.local:4040': { token: 'session-token', user: 'max@kroma.test' } },
      defaultServer: 'http://kroma.local:4040',
    });
    expect(prompts.text).not.toHaveBeenCalled();
  });

  it('signs in with the email and password from the environment', async () => {
    vi.stubEnv('KROMA_EMAIL', 'env@kroma.test');
    vi.stubEnv('KROMA_PASSWORD', 'env-password');
    stubLogin(200, { token: 't', user: {} });

    await loginCommand({});

    expect(requests[0]?.url).toBe('http://localhost:4040/api/auth/login');
    expect(requests[0]?.body).toEqual({ email: 'env@kroma.test', password: 'env-password' });
  });

  it('asks for the password an email flag left out, without echo', async () => {
    stubLogin(200, { token: 't', user: {} });

    await loginCommand({ email: 'max@kroma.test' });

    expect(prompts.text).not.toHaveBeenCalled();
    expect(prompts.password).toHaveBeenCalledTimes(1);
    expect(requests[0]?.body).toEqual({ email: 'max@kroma.test', password: 'typed-password' });
  });

  it('asks for the email a password flag left out', async () => {
    stubLogin(200, { token: 't', user: {} });

    await loginCommand({ password: 'secret' });

    const validate = vi.mocked(prompts.text).mock.lastCall?.[0].validate;
    expect(prompts.text).toHaveBeenCalledTimes(1);
    expect(requests[0]?.body).toEqual({ email: 'typed@kroma.test', password: 'secret' });
    expect(['', 'max'].map((typed) => typeof validate === 'function' && validate(typed))).toEqual([
      'required',
      undefined,
    ]);
  });

  it("reports a refused login with the status and the server's words", async () => {
    stubLogin(401, 'bad credentials');

    await expect(loginCommand({ email: 'a', password: 'b' })).rejects.toThrow(
      'login failed (401): "bad credentials"',
    );
  });

  it('stops when the prompt is cancelled', async () => {
    vi.mocked(prompts.text).mockResolvedValueOnce(Symbol('cancel') as never);
    stubLogin(200, { token: 't' });

    await expect(loginCommand({ password: 'b' })).rejects.toThrow('cancelled');
    expect(requests).toHaveLength(0);
  });

  it('signs in with an approved code when no email or password is given', async () => {
    const deps = approving({ email: 'max@kroma.test' });

    await loginCommand({ server: 'kroma.local:4040' }, deps);

    expect(JSON.parse(readFileSync(config, 'utf8'))).toEqual({
      servers: { 'http://kroma.local:4040': { token: 'code-token', user: 'max@kroma.test' } },
      defaultServer: 'http://kroma.local:4040',
    });
    expect(prompts.outro).toHaveBeenCalledWith(
      `signed in as max@kroma.test; token kept in ${config}`,
    );
  });

  it.each([
    ['opens the browser from a terminal', { isTTY: true }, 1],
    ['opens none when told not to', { isTTY: true, browser: false }, 0],
    ['opens none from a script', { isTTY: false }, 0],
  ])('%s, and names an account that has no name', async (_, { isTTY, ...options }, opened) => {
    const tty = process.stdout.isTTY;
    process.stdout.isTTY = isTTY;

    await loginCommand(options, approving({}));

    process.stdout.isTTY = tty;
    expect(openBrowser).toHaveBeenCalledTimes(opened);
    expect(prompts.outro).toHaveBeenCalledWith(
      `signed in as an unnamed account; token kept in ${config}`,
    );
  });
});
