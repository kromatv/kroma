import { createAccountStorage, type StoredSession, UserId } from '@kromatv/client/accounts';
import { recordingClient } from '@kromatv/client/test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openKeptSession } from '#tv/shared/providers/session-ahead';

const HOME = 'http://home.test';

const KEPT: StoredSession = {
  serverUrl: HOME,
  accessToken: 'kept',
  user: {
    id: UserId.parse('u-alex'),
    email: 'alex@kroma.tv',
    username: 'alex',
    permissions: ['playback'],
    createdAt: '2026-01-01T00:00:00Z',
    hasPin: false,
  },
};

const answer = (token: string, status = 200) =>
  new Response(JSON.stringify({ token, user: KEPT.user }), { status });

const server = vi.fn<typeof fetch>();

function television(kept: StoredSession | null = KEPT, baseUrl = HOME) {
  const held = new Map<string, string>();
  const store = {
    getItem: (key: string) => held.get(key) ?? null,
    setItem: (key: string, value: string) => void held.set(key, value),
    removeItem: (key: string) => void held.delete(key),
  };
  if (kept) {
    createAccountStorage(store).saveSession(kept);
  }
  const later = recordingClient(() => ({ json: { token: 'later', user: KEPT.user } }), { baseUrl });
  return { store, client: later.client };
}

beforeEach(() => {
  server.mockReset();
  server.mockImplementation(async () => answer('ahead'));
  vi.stubGlobal('fetch', server);
});

describe('the session a television kept', () => {
  it('is asked for before the app is drawn, and taken once by who needs it', async () => {
    const { client, store } = television();

    const ahead = openKeptSession('Tizen', store);
    const first = await ahead.open(client, 'kept');
    const next = await ahead.open(client, 'kept');

    expect([first.token, next.token]).toEqual(['ahead', 'later']);
    expect(server.mock.calls.map(([url]) => url)).toEqual([`${HOME}/api/auth/token`]);
  });

  it.each([
    ['another profile', 'another', HOME],
    ['another server', 'kept', 'http://cabin.test'],
  ])('is not given to %s', async (_, accessToken, baseUrl) => {
    const { client, store } = television(KEPT, baseUrl);
    const ahead = openKeptSession('Tizen', store);

    const { token } = await ahead.open(client, accessToken);

    expect(token).toBe('later');
  });

  it('is not asked for when none was kept', async () => {
    const { client, store } = television(null);

    const ahead = openKeptSession('Tizen', store);
    const { token } = await ahead.open(client, 'kept');

    expect(server).not.toHaveBeenCalled();
    expect(token).toBe('later');
  });

  it('tells who takes it that the server refused it', async () => {
    const { client, store } = television();
    server.mockImplementation(async () => answer('none', 401));

    const ahead = openKeptSession('Tizen', store);

    await expect(ahead.open(client, 'kept')).rejects.toThrow();
  });
});
