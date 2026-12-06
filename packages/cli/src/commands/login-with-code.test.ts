import { describe, expect, it, vi } from 'vitest';
import { loginWithCode } from './login-with-code';

const SERVER = 'http://kroma.local:4040';
const INITIATE = '/api/auth/quickconnect/initiate';
const POLL = '/api/auth/quickconnect/poll';

interface Call {
  path: string;
  url: string;
  init: RequestInit;
  body: unknown;
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const pending = () => json({ status: 'pending' });

const expired = () => json({ status: 'expired' });

const pairing = (code: string, secret: string) =>
  json({ code, secret, expiresInSec: 300, authorizeUrl: null });

const authorized = () =>
  json({
    status: 'authorized',
    token: 'session-token',
    accessToken: 'access-token',
    mediaTicket: 'ticket',
    user: { id: 'u1', email: 'max@kroma.test', username: 'max' },
  });

function scriptedServer(answers: Record<string, Response[]>) {
  const calls: Call[] = [];
  const printed: string[] = [];
  const deps = {
    fetch: async (url: string, init: RequestInit) => {
      const path = new URL(url).pathname;
      const body: unknown = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
      calls.push({ path, url, init, body });
      return answers[path]?.shift() ?? json('unscripted', 500);
    },
    sleep: async () => undefined,
    openBrowser: vi.fn(),
    print: (line: string) => printed.push(line),
  };
  return { calls, printed, deps };
}

describe('loginWithCode', () => {
  it('collects the session once the code is approved after a pending poll', async () => {
    const server = scriptedServer({
      [INITIATE]: [pairing('4821', 'secret-1')],
      [POLL]: [pending(), authorized()],
    });

    const session = await loginWithCode(SERVER, server.deps);

    expect(session).toMatchObject({ token: 'session-token', user: 'max@kroma.test' });
    expect(server.calls.map((c) => c.path)).toEqual([INITIATE, POLL, POLL]);
  });

  it('prints the link, the code and the permission before waiting, and opens the link', async () => {
    const server = scriptedServer({
      [INITIATE]: [pairing('4821', 'secret-1')],
      [POLL]: [authorized()],
    });

    await loginWithCode(SERVER, server.deps);

    const output = server.printed.join('\n');
    expect(output).toContain(`${SERVER}/connect?code=4821`);
    expect(output).toContain('the code 4821');
    expect(output).toContain('settings.manage');
    expect(server.deps.openBrowser).toHaveBeenCalledWith(`${SERVER}/connect?code=4821`);
  });

  it('sends the link the server names when it knows its web address', async () => {
    const server = scriptedServer({
      [INITIATE]: [
        json({
          code: '4821',
          secret: 's',
          expiresInSec: 300,
          authorizeUrl: 'https://kroma.tv/connect?code=4821',
        }),
      ],
      [POLL]: [authorized()],
    });

    await loginWithCode(SERVER, server.deps);

    expect(server.deps.openBrowser).toHaveBeenCalledWith('https://kroma.tv/connect?code=4821');
  });

  it('opens nothing and fails when the server names a link that is not a web address', async () => {
    const server = scriptedServer({
      [INITIATE]: [json({ code: '4821', secret: 's', authorizeUrl: 'file:///etc/hosts' })],
    });

    const login = loginWithCode(SERVER, server.deps);

    await expect(login).rejects.toThrow('not a web address');
    expect(server.deps.openBrowser).not.toHaveBeenCalled();
  });

  it('encodes the code it puts in the link it builds', async () => {
    const server = scriptedServer({
      [INITIATE]: [pairing('A&B', 'secret-1')],
      [POLL]: [authorized()],
    });

    await loginWithCode(SERVER, server.deps);

    expect(server.deps.openBrowser).toHaveBeenCalledWith(`${SERVER}/connect?code=A%26B`);
  });

  it('replaces an expired code, handing back the old secret, and prints the new code', async () => {
    const server = scriptedServer({
      [INITIATE]: [pairing('1111', 'secret-1'), pairing('2222', 'secret-2')],
      [POLL]: [expired(), authorized()],
    });

    await loginWithCode(SERVER, server.deps);

    expect(server.calls[2]?.body).toEqual({ prevSecret: 'secret-1' });
    expect(server.calls[3]?.init.headers).toEqual({ 'x-kroma-pairing-secret': 'secret-2' });
    expect(server.printed.join('\n')).toContain('2222');
    expect(server.deps.openBrowser).toHaveBeenCalledTimes(1);
  });

  it('gives up after three codes expire unapproved', async () => {
    const server = scriptedServer({
      [INITIATE]: [pairing('1', 'a'), pairing('2', 'b'), pairing('3', 'c')],
      [POLL]: [expired(), expired(), expired()],
    });

    await expect(loginWithCode(SERVER, server.deps)).rejects.toThrow('run kroma login again');
  });

  it('keeps the secret out of every URL, sending it in the pairing header', async () => {
    const server = scriptedServer({
      [INITIATE]: [pairing('4821', 'secret-1')],
      [POLL]: [pending(), authorized()],
    });

    await loginWithCode(SERVER, server.deps);

    expect(server.calls.filter((c) => c.url.includes('secret-1'))).toEqual([]);
    expect(server.calls[1]?.init.headers).toEqual({ 'x-kroma-pairing-secret': 'secret-1' });
  });

  it('tells a server without Quick Connect to be signed in to with a password', async () => {
    const server = scriptedServer({ [INITIATE]: [json('not found', 404)] });

    await expect(loginWithCode(SERVER, server.deps)).rejects.toThrow(
      'this server has no Quick Connect; use --email and --password',
    );
  });

  it('says so when too many codes are already waiting', async () => {
    const server = scriptedServer({ [INITIATE]: [json('busy', 429)] });

    await expect(loginWithCode(SERVER, server.deps)).rejects.toThrow('too many sign-in codes');
  });

  it("reports any other refusal with the status and the server's words", async () => {
    const server = scriptedServer({ [INITIATE]: [new Response('boom', { status: 500 })] });

    await expect(loginWithCode(SERVER, server.deps)).rejects.toThrow(
      'could not get a sign-in code (500): boom',
    );
  });

  it('stops when a poll is refused', async () => {
    const server = scriptedServer({
      [INITIATE]: [pairing('4821', 'secret-1')],
      [POLL]: [json('down', 502)],
    });

    await expect(loginWithCode(SERVER, server.deps)).rejects.toThrow(
      'waiting for approval failed (502)',
    );
  });
});
