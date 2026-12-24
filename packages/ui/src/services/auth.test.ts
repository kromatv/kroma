// @vitest-environment jsdom
import { KromaApiError, type KromaClient, type SessionStorage } from '@kromatv/client';
import {
  createAccountStorage,
  type SessionResult,
  type StoredSession,
  type User,
  UserId,
} from '@kromatv/client/accounts';
import { createStyleTestHost } from '#ui/testing-style';
import { fakeClient } from '@kromatv/client/test';
import { act, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAuthSession } from './auth.hook';

const user = (over: Partial<User> = {}): User => ({
  id: UserId.parse('u1'),
  username: 'ada',
  email: 'ada@test.dev',
  permissions: [],
  createdAt: '2026-01-01T00:00:00.000Z',
  hasPin: false,
  ...over,
});

const stored = (over: Partial<StoredSession> = {}): StoredSession => ({
  accessToken: 'access-1',
  user: user(),
  ...over,
});

function sessionClient(accounts: Partial<KromaClient['accounts']> = {}) {
  const client = fakeClient({
    accounts: {
      exchangeToken: vi.fn(async () => ({ token: 'session-1', user: user() })),
      relock: vi.fn(async () => undefined),
      logout: vi.fn(async () => undefined),
      ...accounts,
    },
  });
  return Object.assign(client, { setAuthToken: vi.fn(), setRefreshHandler: vi.fn() });
}

/** An API failure shaped the way the server sends it. */
const apiError = (status: number, body?: unknown) => new KromaApiError(status, 'nope', body);

/** In-memory device store: this runner has no localStorage. */
const map = new Map<string, string>();
const deviceStore: SessionStorage = {
  getItem: (key) => map.get(key) ?? null,
  setItem: (key, value) => {
    map.set(key, value);
  },
  removeItem: (key) => {
    map.delete(key);
  },
};
const testHost = createStyleTestHost({ deviceStore });
const { renderHook } = testHost;
const { clearSession, saveSession, loadSession, loadAccounts } = createAccountStorage(deviceStore);
function memoryStore() {
  map.clear();
  return map;
}

type Client = ReturnType<typeof sessionClient>;

const lastBearer = (client: Client) => client.setAuthToken.mock.lastCall?.[0];

const noop = () => undefined;

function deferred<T>() {
  let resolve: (value: T) => void = noop;
  let reject: (reason: Error) => void = noop;
  const promise = new Promise<T>((settle, fail) => {
    resolve = settle;
    reject = fail;
  });
  return { promise, resolve, reject };
}

async function mount(client: Client | null) {
  const view = renderHook(() => useAuthSession(client));
  await waitFor(() => expect(view.result.current.ready).toBe(true));
  return view;
}

async function renewBearer(client: Client): Promise<string | undefined> {
  const handler = client.setRefreshHandler.mock.calls[0]?.[0];
  let token: string | undefined;
  await act(async () => {
    token = await handler?.();
  });
  return token;
}

beforeEach(() => {
  memoryStore();
  clearSession();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('boot', () => {
  it('is ready and signed out with no remembered account', async () => {
    const client = sessionClient();
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.user).toBeNull();
  });

  it('is ready with no client at all', async () => {
    const { result } = renderHook(() => useAuthSession(null));
    await waitFor(() => expect(result.current.ready).toBe(true));
  });

  it('silently exchanges a remembered access token for a session', async () => {
    saveSession(stored());
    const client = sessionClient();
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(client.accounts.exchangeToken).toHaveBeenCalledWith('access-1');
    expect(result.current.user?.id).toBe('u1');
    expect(client.setAuthToken).toHaveBeenCalledWith('session-1');
  });

  it('adopts the exchange the router already settled instead of asking again', async () => {
    saveSession(stored());
    const client = sessionClient();
    await client.session.sharedTokenExchange('access-1', async () => ({
      token: 'session-0',
      user: user(),
    }));
    client.session.setSessionToken('session-0');

    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(client.accounts.exchangeToken).not.toHaveBeenCalled();
    expect(client.setAuthToken).toHaveBeenCalledWith('session-0');
    expect(result.current.user?.id).toBe('u1');
  });

  it('asks again when the settled exchange signed in somebody else', async () => {
    saveSession(stored());
    const client = sessionClient();
    const other = user({ id: UserId.parse('u2') });
    await client.session.sharedTokenExchange('access-1', async () => ({
      token: 'session-0',
      user: other,
    }));
    client.session.setSessionToken('session-0');

    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.ready).toBe(true));

    expect(client.accounts.exchangeToken).toHaveBeenCalledWith('access-1');
    expect(result.current.user?.id).toBe('u1');
  });

  // The account stays REMEMBERED: a PIN profile, or a token that needs a fresh
  // login, should land on the picker rather than be forgotten.
  it('drops to the picker when the boot exchange fails', async () => {
    saveSession(stored());
    const client = sessionClient({
      exchangeToken: vi.fn(async () => {
        throw apiError(401, { pinRequired: true });
      }),
    });
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.user).toBeNull();
  });

  describe('with the reads of the account at hand', () => {
    const drawable = Promise.resolve(true);

    it('signs the account in on the screen before the server has answered', async () => {
      saveSession(stored());
      const answer = deferred<SessionResult>();
      const client = sessionClient({ exchangeToken: () => answer.promise });

      const { result } = renderHook(() => useAuthSession(client, drawable));
      await waitFor(() => expect(result.current.ready).toBe(true));
      const early = { user: result.current.user?.username, bearer: lastBearer(client) };
      await act(async () =>
        answer.resolve({ token: 'session-1', user: user({ username: 'eve' }) }),
      );

      expect(early).toEqual({ user: 'ada', bearer: undefined });
      expect(result.current.user?.username).toBe('eve');
      expect(lastBearer(client)).toBe('session-1');
    });

    it('signs it out when the server refuses it', async () => {
      saveSession(stored());
      const answer = deferred<SessionResult>();
      const client = sessionClient({ exchangeToken: () => answer.promise });

      const { result } = renderHook(() => useAuthSession(client, drawable));
      await waitFor(() => expect(result.current.user?.username).toBe('ada'));
      await act(async () => answer.reject(apiError(401)));

      expect(result.current.user).toBeNull();
      expect(result.current.ready).toBe(true);
    });

    it('goes by the server when it answered first', async () => {
      saveSession(stored());
      const reads = deferred<boolean>();
      const client = sessionClient({
        exchangeToken: async () => {
          throw apiError(401);
        },
      });

      const { result } = renderHook(() => useAuthSession(client, reads.promise));
      await waitFor(() => expect(result.current.ready).toBe(true));
      await act(async () => reads.resolve(true));

      expect(result.current.user).toBeNull();
    });

    it('waits for the server when there are none', async () => {
      saveSession(stored());
      const client = sessionClient({ exchangeToken: () => new Promise(() => undefined) });

      const none = Promise.resolve(false);
      const { result } = renderHook(() => useAuthSession(client, none));
      await act(async () => void (await none));

      expect(result.current.ready).toBe(false);
      expect(result.current.user).toBeNull();
    });
  });

  it('installs a refresh handler and removes it on unmount', () => {
    const client = sessionClient();
    const { unmount } = renderHook(() => useAuthSession(client));
    expect(client.setRefreshHandler).toHaveBeenCalledWith(expect.any(Function));
    unmount();
    expect(client.setRefreshHandler).toHaveBeenLastCalledWith();
  });

  it.each([new TypeError('offline'), apiError(502)])(
    'keeps the active account during a server restart (%s)',
    async (error) => {
      saveSession(stored());
      const client = sessionClient({ exchangeToken: vi.fn().mockRejectedValue(error) });
      const { result } = renderHook(() => useAuthSession(client));
      await waitFor(() => expect(result.current.ready).toBe(true));
      expect(result.current.user?.id).toBe('u1');
      expect(createAccountStorage(deviceStore).loadSession()?.accessToken).toBe('access-1');
    },
  );

  it('does not sign out when a refresh encounters a temporary gateway failure', async () => {
    saveSession(stored());
    const exchangeToken = vi
      .fn()
      .mockResolvedValueOnce({ token: 'session-1', user: user() })
      .mockRejectedValueOnce(apiError(503));
    const client = sessionClient({ exchangeToken });
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.user?.id).toBe('u1'));
    const refresh = client.setRefreshHandler.mock.calls[0]?.[0];
    await act(async () => {
      await refresh?.();
    });
    expect(result.current.user?.id).toBe('u1');
    expect(createAccountStorage(deviceStore).loadSession()).not.toBeNull();
  });
});

describe('a refused access token', () => {
  it.each([401, 403])(
    'at boot leaves the account on the picker, signed out (%s)',
    async (status) => {
      saveSession(stored());
      const client = sessionClient({ exchangeToken: vi.fn().mockRejectedValue(apiError(status)) });

      const { result } = await mount(client);

      expect(result.current.session).toBeNull();
      expect(result.current.accounts.map((a) => a.user.id)).toEqual(['u1']);
      expect(loadSession()).toBeNull();
      expect(loadAccounts()).toHaveLength(1);
      expect(lastBearer(client)).toBeUndefined();
    },
  );

  it.each([401, 403])('at a refresh signs out and keeps the account (%s)', async (status) => {
    saveSession(stored());
    const exchangeToken = vi
      .fn()
      .mockResolvedValueOnce({ token: 'session-1', user: user() })
      .mockRejectedValueOnce(apiError(status));
    const client = sessionClient({ exchangeToken });
    const { result } = await mount(client);

    const token = await renewBearer(client);

    expect(token).toBeUndefined();
    expect(result.current.user).toBeNull();
    expect(loadSession()).toBeNull();
    expect(loadAccounts()).toHaveLength(1);
    expect(lastBearer(client)).toBeUndefined();
  });
});

describe('a silent refresh', () => {
  it('signs the next requests with a new bearer and keeps what changed of the account', async () => {
    saveSession(stored());
    const exchangeToken = vi
      .fn()
      .mockResolvedValueOnce({ token: 'session-1', user: user() })
      .mockResolvedValueOnce({ token: 'session-2', user: user({ username: 'grace' }) });
    const client = sessionClient({ exchangeToken });
    const { result } = await mount(client);

    const token = await renewBearer(client);

    expect(token).toBe('session-2');
    expect(lastBearer(client)).toBe('session-2');
    expect(result.current.user?.username).toBe('grace');
    expect(loadSession()).toMatchObject({ accessToken: 'access-1', user: { username: 'grace' } });
  });

  it('asks the server nothing while nobody is signed in', async () => {
    const client = sessionClient();
    await mount(client);

    const token = await renewBearer(client);

    expect(token).toBeUndefined();
    expect(client.accounts.exchangeToken).not.toHaveBeenCalled();
  });

  it('shows nobody when the account in use was signed in by another tab', async () => {
    const client = sessionClient();
    const { result } = await mount(client);
    saveSession(stored());

    const token = await renewBearer(client);

    expect(token).toBe('session-1');
    expect(result.current.user).toBeNull();
  });

  it('keeps the bearer it had when the server cannot be reached', async () => {
    saveSession(stored());
    const exchangeToken = vi
      .fn()
      .mockResolvedValueOnce({ token: 'session-1', user: user() })
      .mockRejectedValueOnce(new TypeError('offline'));
    const client = sessionClient({ exchangeToken });
    await mount(client);

    const token = await renewBearer(client);

    expect(token).toBeUndefined();
    expect(lastBearer(client)).toBe('session-1');
  });
});

function answeredLater(client: Client) {
  const answer: { taken?: (opened: SessionResult) => void; refused?: (error: Error) => void } = {};
  const pending = new Promise<SessionResult>((taken, refused) => {
    Object.assign(answer, { taken, refused });
  });
  client.accounts.exchangeToken = vi.fn(() => pending);
  return { answer, renewed: renewBearer(client) };
}

async function signedIn() {
  saveSession(stored());
  const client = sessionClient();
  const { result } = await mount(client);
  return { client, result };
}

describe('a silent refresh answered once the account was left', () => {
  it.each(['logout', 'switchProfile'] as const)(
    'signs nobody back in after %s',
    async (leaving) => {
      const { client, result } = await signedIn();
      const late = answeredLater(client);
      await act(async () => result.current[leaving]());

      late.answer.taken?.({ token: 'late', user: user() });

      expect(await late.renewed).toBeUndefined();
      expect(lastBearer(client)).toBeUndefined();
      expect(loadSession()).toBeNull();
      expect(result.current.user).toBeNull();
    },
  );

  it('leaves the account signed in since as it is', async () => {
    const { client, result } = await signedIn();
    const grace = user({ id: UserId.parse('u2'), username: 'grace' });
    const late = answeredLater(client);
    act(() => result.current.apply({ accessToken: 'access-2', token: 'session-2', user: grace }));
    late.answer.taken?.({ token: 'late', user: user() });
    await late.renewed;

    expect(lastBearer(client)).toBe('session-2');
    expect(loadSession()?.user.id).toBe('u2');
    expect(result.current.user?.username).toBe('grace');
  });

  it('does not sign out the account signed in since when it is refused', async () => {
    const { client, result } = await signedIn();
    const grace = user({ id: UserId.parse('u2'), username: 'grace' });
    const late = answeredLater(client);
    act(() => result.current.apply({ accessToken: 'access-2', token: 'session-2', user: grace }));
    late.answer.refused?.(apiError(401));
    await late.renewed;

    expect(lastBearer(client)).toBe('session-2');
    expect(result.current.user?.username).toBe('grace');
  });
});

describe('an app closed during the boot exchange', () => {
  it('drops the answer that comes back after it', async () => {
    saveSession(stored());
    const client = sessionClient();
    const { unmount } = renderHook(() => useAuthSession(client));

    unmount();
    await new Promise((settled) => setTimeout(settled, 0));

    expect(client.setAuthToken).not.toHaveBeenCalled();
  });

  it('drops the refusal that comes back after it', async () => {
    saveSession(stored());
    const client = sessionClient({ exchangeToken: vi.fn().mockRejectedValue(apiError(401)) });
    const { unmount } = renderHook(() => useAuthSession(client));

    unmount();
    await new Promise((settled) => setTimeout(settled, 0));

    expect(loadSession()?.user.id).toBe('u1');
  });
});

describe('the accounts remembered on this device', () => {
  it('are listed before there is a server to ask', async () => {
    saveSession(stored());

    const { result } = await mount(null);

    expect(result.current.accounts.map((a) => a.user.id)).toEqual(['u1']);
    expect(result.current.user).toBeNull();
  });
});

describe('the media ticket', () => {
  it('is handed over by the boot exchange', async () => {
    saveSession(stored());
    const client = sessionClient({
      exchangeToken: vi.fn(async () => ({ token: 't', user: user(), mediaTicket: 'boot-ticket' })),
    });

    await mount(client);

    expect(client.session.sessionMediaTicket()).toBe('boot-ticket');
  });

  it('is handed over by a sign in', async () => {
    const client = sessionClient();
    const { result } = await mount(client);

    act(() =>
      result.current.apply({ accessToken: 'a', token: 's', user: user(), mediaTicket: 'ticket' }),
    );

    expect(client.session.sessionMediaTicket()).toBe('ticket');
    expect(lastBearer(client)).toBe('s');
  });
});

describe('activate', () => {
  it('signs into a remembered account', async () => {
    const client = sessionClient();
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.ready).toBe(true));

    let out: unknown;
    await act(async () => {
      out = await result.current.activate(stored());
    });
    expect(out).toEqual({ ok: true });
    expect(result.current.user?.id).toBe('u1');
  });

  it('passes the PIN through to the exchange', async () => {
    const client = sessionClient();
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.ready).toBe(true));
    await act(async () => {
      await result.current.activate(stored(), '1234');
    });
    expect(client.accounts.exchangeToken).toHaveBeenCalledWith('access-1', '1234');
  });

  it('asks for a PIN when the server says one is required', async () => {
    const client = sessionClient({
      exchangeToken: vi.fn(async () => {
        throw apiError(401, { pinRequired: true });
      }),
    });
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.ready).toBe(true));
    const out = await result.current.activate(stored());
    expect(out).toMatchObject({ needsPin: true });
  });

  // A PIN added on another device leaves our cached `hasPin` stale, so the
  // server's flag has to win - but the cached one is the fallback.
  it('asks for a PIN from the cached flag when the server sends none', async () => {
    const client = sessionClient({
      exchangeToken: vi.fn(async () => {
        throw apiError(401);
      }),
    });
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.ready).toBe(true));
    const out = await result.current.activate(stored({ user: user({ hasPin: true }) }));
    expect(out).toMatchObject({ needsPin: true });
  });

  // A dead token is NOT a PIN problem: asking for a PIN would loop the viewer
  // through a prompt that can never succeed.
  it('does not ask for a PIN when the token itself is invalid', async () => {
    const client = sessionClient({
      exchangeToken: vi.fn(async () => {
        throw apiError(401, { tokenInvalid: true });
      }),
    });
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.ready).toBe(true));
    const out = await result.current.activate(stored({ user: user({ hasPin: true }) }));
    expect(out).toMatchObject({ needsPin: false });
  });

  it('surfaces the cooldown when too many PINs have been tried', async () => {
    const client = sessionClient({
      exchangeToken: vi.fn(async () => {
        throw apiError(429, { retryAfter: 45 });
      }),
    });
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.ready).toBe(true));
    const out = await result.current.activate(stored());
    expect(out).toMatchObject({ needsPin: true, retryAfter: 45 });
  });

  it('defaults the cooldown when the server does not name one', async () => {
    const client = sessionClient({
      exchangeToken: vi.fn(async () => {
        throw apiError(429);
      }),
    });
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.ready).toBe(true));
    const out = await result.current.activate(stored());
    expect(out).toMatchObject({ retryAfter: 30 });
  });

  it('defaults the cooldown when the server names one it cannot count down', async () => {
    const client = sessionClient({
      exchangeToken: vi.fn(async () => {
        throw apiError(429, { retryAfter: 'in a minute' });
      }),
    });
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.ready).toBe(true));
    const out = await result.current.activate(stored());
    expect(out).toMatchObject({ retryAfter: 30 });
  });

  // A server that never answered says nothing about the token: routing to a
  // full re-login here strands a viewer whose wifi dropped for a second.
  it('reports a transport failure as unreachable rather than a dead token', async () => {
    const client = sessionClient({
      exchangeToken: vi.fn(async () => {
        throw new TypeError('Failed to fetch');
      }),
    });
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.ready).toBe(true));
    const out = await result.current.activate(stored({ user: user({ hasPin: true }) }));
    expect(out).toEqual({ ok: false, needsPin: false, unreachable: true });
  });

  it.each([401, 403, 500])('passes on what the server said of a refusal (%s)', async (status) => {
    const client = sessionClient({
      exchangeToken: vi.fn().mockRejectedValue(apiError(status, { error: ' Compte suspendu ' })),
    });
    const { result } = await mount(client);

    const out = await result.current.activate(stored());

    expect(out).toEqual({ ok: false, needsPin: false, error: 'Compte suspendu' });
  });

  it.each([{ tokenInvalid: true }, { pinRequired: true }])(
    'reads %j only on a 401',
    async (body) => {
      const client = sessionClient({
        exchangeToken: vi.fn().mockRejectedValue(apiError(500, body)),
      });
      const { result } = await mount(client);

      const out = await result.current.activate(stored({ user: user({ hasPin: true }) }));

      expect(out).toEqual({ ok: false, needsPin: false, error: '' });
    },
  );

  it('leaves the account in use signed in when the other one is refused', async () => {
    saveSession(stored());
    const exchangeToken = vi
      .fn()
      .mockResolvedValueOnce({ token: 'session-1', user: user() })
      .mockRejectedValueOnce(apiError(401, { pinRequired: true, error: 'PIN' }));
    const client = sessionClient({ exchangeToken });
    const { result } = await mount(client);

    const out = await result.current.activate(
      stored({ accessToken: 'access-2', user: user({ id: UserId.parse('u2') }) }),
    );

    expect(out).toEqual({ ok: false, needsPin: true, error: 'PIN' });
    expect(result.current.user?.id).toBe('u1');
    expect(lastBearer(client)).toBe('session-1');
    expect(loadSession()?.user.id).toBe('u1');
  });

  it('fails as unreachable without a client', async () => {
    const { result } = renderHook(() => useAuthSession(null));
    await waitFor(() => expect(result.current.ready).toBe(true));
    const out = await result.current.activate(stored());
    expect(out).toEqual({ ok: false, needsPin: false, unreachable: true });
  });
});

describe('apply', () => {
  it('signs in from a fresh login result', async () => {
    const client = sessionClient();
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => {
      result.current.apply({
        accessToken: 'a2',
        token: 's2',
        user: user({ id: UserId.parse('u2') }),
      });
    });
    expect(result.current.user?.id).toBe('u2');
    expect(result.current.accounts.some((a) => a.user.id === 'u2')).toBe(true);
  });
});

describe('switchProfile', () => {
  // Re-LOCK, not forget: the next switch-in must ask for the PIN again.
  it('re-locks the access token and returns to the picker', async () => {
    saveSession(stored());
    const client = sessionClient();
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.user).not.toBeNull());
    act(() => result.current.switchProfile());
    expect(client.accounts.relock).toHaveBeenCalledWith('access-1');
    expect(result.current.user).toBeNull();
    expect(lastBearer(client)).toBeUndefined();
    expect(loadSession()).toBeNull();
    expect(loadAccounts()).toHaveLength(1);
  });

  it('returns to the picker even when the server cannot be told', async () => {
    saveSession(stored());
    const client = sessionClient({ relock: vi.fn().mockRejectedValue(new TypeError('offline')) });
    const { result } = await mount(client);

    act(() => result.current.switchProfile());

    expect(result.current.user).toBeNull();
    expect(loadSession()).toBeNull();
  });

  it('has nothing to lock while nobody is signed in', async () => {
    const client = sessionClient();
    const { result } = await mount(client);

    act(() => result.current.switchProfile());

    expect(client.accounts.relock).not.toHaveBeenCalled();
  });

  it('clears the active account with no server to tell', async () => {
    saveSession(stored());
    const { result } = await mount(null);

    act(() => result.current.switchProfile());

    expect(loadSession()).toBeNull();
    expect(result.current.accounts).toHaveLength(1);
  });
});

describe('forget', () => {
  it('revokes and signs out when the forgotten account is the active one', async () => {
    saveSession(stored());
    const client = sessionClient();
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.user).not.toBeNull());
    act(() => result.current.forget(UserId.parse('u1')));
    expect(client.accounts.logout).toHaveBeenCalledWith('access-1');
    expect(result.current.user).toBeNull();
    expect(lastBearer(client)).toBeUndefined();
    expect(result.current.accounts).toEqual([]);
    expect(loadSession()).toBeNull();
  });

  it('takes another account off the list without revoking anything', async () => {
    saveSession(stored({ accessToken: 'access-2', user: user({ id: UserId.parse('u2') }) }));
    saveSession(stored());
    const client = sessionClient();
    const { result } = await mount(client);

    act(() => result.current.forget(UserId.parse('u2')));

    expect(result.current.accounts.map((a) => a.user.id)).toEqual(['u1']);
    expect(client.accounts.logout).not.toHaveBeenCalled();
    expect(lastBearer(client)).toBe('session-1');
  });

  it('forgets the account even when the server cannot be told', async () => {
    saveSession(stored());
    const client = sessionClient({ logout: vi.fn().mockRejectedValue(new TypeError('offline')) });
    const { result } = await mount(client);

    act(() => result.current.forget(UserId.parse('u1')));

    expect(result.current.user).toBeNull();
    expect(loadAccounts()).toEqual([]);
  });

  it('takes an account off the picker while nobody is signed in', async () => {
    saveSession(stored());
    clearSession();
    const client = sessionClient();
    const { result } = await mount(client);

    act(() => result.current.forget(UserId.parse('u1')));

    expect(result.current.accounts).toEqual([]);
    expect(client.accounts.logout).not.toHaveBeenCalled();
  });

  it('forgets an account with no server to tell', async () => {
    saveSession(stored());
    const { result } = await mount(null);

    act(() => result.current.forget(UserId.parse('u1')));

    expect(result.current.accounts).toEqual([]);
    expect(loadSession()).toBeNull();
  });

  it('leaves the session alone when another account is forgotten', async () => {
    saveSession(stored());
    const client = sessionClient();
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.user).not.toBeNull());
    act(() => result.current.forget(UserId.parse('someone-else')));
    expect(result.current.user?.id).toBe('u1');
  });
});

describe('logout', () => {
  it('revokes, forgets the device and signs out', async () => {
    saveSession(stored());
    const client = sessionClient();
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.user).not.toBeNull());
    await act(async () => {
      await result.current.logout();
    });
    expect(client.accounts.logout).toHaveBeenCalledWith('access-1');
    expect(result.current.user).toBeNull();
    expect(result.current.accounts.some((a) => a.user.id === 'u1')).toBe(false);
    expect(lastBearer(client)).toBeUndefined();
    expect(loadSession()).toBeNull();
    expect(loadAccounts()).toEqual([]);
  });

  it('closes the server session and keeps the list while nobody is signed in', async () => {
    saveSession(stored());
    clearSession();
    const client = sessionClient();
    const { result } = await mount(client);

    await act(() => result.current.logout());

    expect(client.accounts.logout).toHaveBeenCalledWith(undefined);
    expect(result.current.accounts).toHaveLength(1);
  });

  it('forgets the device with no server to tell', async () => {
    saveSession(stored());
    const { result } = await mount(null);

    await act(() => result.current.logout());

    expect(result.current.accounts).toEqual([]);
    expect(loadSession()).toBeNull();
  });

  // Best-effort: the server may be unreachable, and the viewer still expects
  // to end up signed out locally.
  it('signs out even when the server revocation fails', async () => {
    saveSession(stored());
    const client = sessionClient({
      logout: vi.fn(async () => {
        throw new Error('offline');
      }),
    });
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.user).not.toBeNull());
    await act(async () => {
      await result.current.logout();
    });
    expect(result.current.user).toBeNull();
  });
});

describe('updateUser', () => {
  it('merges a patch into the active user', async () => {
    saveSession(stored());
    const client = sessionClient();
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.user).not.toBeNull());
    act(() => result.current.updateUser({ username: 'grace' }));
    expect(result.current.user?.username).toBe('grace');
    expect(loadSession()).toMatchObject({ accessToken: 'access-1', user: { username: 'grace' } });
    expect(loadAccounts().map((a) => a.user.username)).toEqual(['grace']);
  });

  it('shows on the picker the lock the account was given since', async () => {
    saveSession(stored());
    const { result } = await mount(sessionClient());
    act(() => result.current.updateUser({ hasPin: true }));

    act(() => result.current.switchProfile());

    expect(result.current.accounts.map((a) => a.user.hasPin)).toEqual([true]);
  });

  it('leaves the account signed in since as it is', async () => {
    saveSession(stored());
    const { result } = await mount(sessionClient());
    const { updateUser, apply } = result.current;
    const grace = user({ id: UserId.parse('u2'), username: 'grace' });
    act(() => apply({ accessToken: 'access-2', token: 'session-2', user: grace }));

    act(() => updateUser({ username: 'ada lovelace' }));

    expect(result.current.user?.username).toBe('grace');
    expect(loadSession()).toMatchObject({ accessToken: 'access-2', user: { username: 'grace' } });
  });

  it('does nothing when signed out', async () => {
    const client = sessionClient();
    const { result } = renderHook(() => useAuthSession(client));
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => result.current.updateUser({ username: 'grace' }));
    expect(result.current.user).toBeNull();
  });
});
