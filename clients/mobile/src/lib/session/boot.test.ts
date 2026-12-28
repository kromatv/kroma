// @vitest-environment jsdom

import { KromaApiError } from '@kromatv/client';
import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deferred } from '#mobile/lib/deferred.fixture';
import { appIs } from '#mobile/lib/phone-screen.fixture';

const loadServers = vi.hoisted(() => vi.fn(async () => [] as Array<{ url: string }>));
const loadAccounts = vi.hoisted(() => vi.fn(async () => [] as Account[]));
const loadActive = vi.hoisted(() =>
  vi.fn(async () => null as { serverUrl: string; userId: string } | null),
);
const loadRemoved = vi.hoisted(() => vi.fn(async () => new Array<Profile>()));
vi.mock('#mobile/lib/storage', () => ({ loadServers, loadAccounts, loadActive, loadRemoved }));

const passBootBiometricGate = vi.hoisted(() => vi.fn(async () => true));
vi.mock('#mobile/lib/biometric-gate', () => ({ passBootBiometricGate }));

const sweepAccountFolders = vi.hoisted(() => vi.fn(async (_kept: Account[]) => undefined));
vi.mock('#mobile/lib/offline/account-folder', () => ({ sweepAccountFolders }));

import { useBootRestore } from './boot.hook';

interface Profile {
  serverUrl: string;
  userId: string;
}

interface Account {
  serverUrl: string;
  accessToken: string;
  user: { id: string; username: string; hasPin?: boolean };
}

const withAccounts = (accounts: Record<string, unknown>) => () => ({ accounts });

const account = (over: Partial<Account> = {}): Account => ({
  serverUrl: 'https://attic',
  accessToken: 'device-token',
  user: { id: 'u1', username: 'max', hasPin: false },
  ...over,
});

function deps(over: Record<string, unknown> = {}) {
  const persisted: Account[][] = [];
  const offline: Account[] = [];
  const state = {
    accounts: [] as Account[],
    hydratedServers: null as Array<{ url: string }> | null,
    hydratedAccounts: null as Account[] | null,
    hydratedRemoved: new Array<Profile>(),
    entered: null as {
      url: string;
      accessToken: string;
      token?: string;
      user: unknown;
      mediaTicket?: string;
    } | null,
    offline,
    serverUrl: undefined as string | null | undefined,
    signedOut: 0,
    forgotten: [] as Array<[string, string]>,
    persisted,
  };
  const d = {
    accounts: {
      ref: {
        get current() {
          return state.accounts;
        },
      },
      hydrate: (a: Account[]) => {
        state.hydratedAccounts = a;
        state.accounts = a;
      },
      persist: (a: Account[]) => {
        persisted.push(a);
        state.accounts = a;
      },
      forget: (url: string, id: string) => state.forgotten.push([url, id]),
    },
    servers: {
      hydrate: (s: Array<{ url: string }>) => {
        state.hydratedServers = s;
      },
      persist: vi.fn(),
    },
    removed: {
      hydrate: (removed: Profile[]) => {
        state.hydratedRemoved = removed;
      },
    },
    makeClient: vi.fn(
      withAccounts({
        exchangeToken: vi.fn(async () => ({ token: 'live', user: { id: 'u1', username: 'max' } })),
        login: vi.fn(async () => ({
          accessToken: 'dev-access',
          token: 'dev-live',
          user: { id: 'dev', username: 'dev' },
        })),
      }),
    ),
    enterSession: (entry: NonNullable<typeof state.entered>) => {
      const { mediaTicket, ...rest } = entry;
      state.entered = { ...rest, ...(mediaTicket ? { mediaTicket } : {}) };
    },
    enterOffline: async (a: Account) => {
      offline.push(a);
    },
    setServerUrl: (url: string | null) => {
      state.serverUrl = url;
    },
    setSignedOut: () => {
      state.signedOut += 1;
    },
    ...over,
  };
  return { d: d as never, state };
}

async function flush() {
  for (let i = 0; i < 20; i += 1) {
    await Promise.resolve();
  }
}

async function boot(over: Record<string, unknown> = {}) {
  const { d, state } = deps(over);
  const view = renderHook(() => useBootRestore(d));
  await waitFor(() => expect(state.hydratedAccounts).not.toBeNull());
  return { state, view };
}

beforeEach(() => {
  loadServers.mockResolvedValue([]);
  loadAccounts.mockResolvedValue([]);
  loadActive.mockResolvedValue(null);
  loadRemoved.mockResolvedValue([]);
  passBootBiometricGate.mockResolvedValue(true);
  vi.stubGlobal('__DEV__', false);
  vi.stubEnv('EXPO_PUBLIC_KROMA_SERVER', '');
  vi.stubEnv('EXPO_PUBLIC_KROMA_DEV_LOGIN', '');
});

describe('restoring what was saved', () => {
  it('hydrates both lists from device storage', async () => {
    loadServers.mockResolvedValue([{ url: 'https://attic' }]);
    loadAccounts.mockResolvedValue([account()]);
    const { state } = await boot();
    expect(state.hydratedServers).toEqual([{ url: 'https://attic' }]);
    expect(state.hydratedAccounts).toHaveLength(1);
  });

  it('hydrates the profiles taken off the picker', async () => {
    const kid = { serverUrl: 'https://attic', userId: 'kid' };
    loadRemoved.mockResolvedValue([kid]);

    const { state } = await boot();

    expect(state.hydratedRemoved).toEqual([kid]);
  });

  it('reads all three in parallel', async () => {
    await boot();
    expect(loadServers).toHaveBeenCalled();
    expect(loadAccounts).toHaveBeenCalled();
    expect(loadActive).toHaveBeenCalled();
  });

  it('clears what the phone kept for accounts it no longer remembers', async () => {
    loadAccounts.mockResolvedValue([account()]);

    await boot();

    expect(sweepAccountFolders).toHaveBeenCalledWith([account()]);
  });

  it('deletes nothing when the keychain cannot say which accounts it holds', async () => {
    appIs('visible');
    loadAccounts.mockRejectedValue(new Error('the keychain is shut'));

    const { state } = await boot();

    expect(state.signedOut).toBe(1);
    expect(sweepAccountFolders).not.toHaveBeenCalled();
  });

  it('waits for the phone to be unlocked before it says who is signed in', async () => {
    appIs('hidden');
    loadAccounts
      .mockRejectedValueOnce(new Error('the keychain is shut'))
      .mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });

    const { d, state } = deps();
    renderHook(() => useBootRestore(d));
    await flush();
    const whileLocked = state.hydratedAccounts;
    appIs('visible');
    await waitFor(() => expect(state.entered).not.toBeNull());

    expect(whileLocked).toBeNull();
    expect(state.signedOut).toBe(0);
    expect(sweepAccountFolders).toHaveBeenCalledExactlyOnceWith([account()]);
  });
});

describe('with nothing to resume', () => {
  it('lands signed out on a fresh install', async () => {
    const { state } = await boot();
    expect(state.signedOut).toBe(1);
    expect(state.serverUrl).toBeNull();
    expect(state.entered).toBeNull();
  });

  it('offers the first saved server as the starting point', async () => {
    loadServers.mockResolvedValue([{ url: 'https://attic' }, { url: 'https://salon' }]);
    const { state } = await boot();
    expect(state.serverUrl).toBe('https://attic');
    expect(state.signedOut).toBe(1);
  });

  it('lands signed out when the active pointer names an account that is gone', async () => {
    loadAccounts.mockResolvedValue([account({ user: { id: 'u2', username: 'other' } })]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });
    const { state } = await boot();
    expect(state.entered).toBeNull();
    expect(state.signedOut).toBe(1);
  });
});

describe('the standalone biometric lock', () => {
  it('resumes when the prompt passes', async () => {
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });
    const { state } = await boot();
    expect(state.entered).toMatchObject({ url: 'https://attic', accessToken: 'device-token' });
  });

  it('REFUSES the resume when the prompt fails', async () => {
    passBootBiometricGate.mockResolvedValue(false);
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });
    const { state } = await boot();
    expect(state.entered).toBeNull();
    expect(state.signedOut).toBe(1);
  });

  it('keeps the account when the prompt fails', async () => {
    passBootBiometricGate.mockResolvedValue(false);
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });
    const { state } = await boot();
    expect(state.forgotten).toEqual([]);
    expect(state.serverUrl).toBe('https://attic');
  });

  it('asks about the account it is about to resume', async () => {
    const a = account();
    loadAccounts.mockResolvedValue([a]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });
    await boot();
    expect(passBootBiometricGate).toHaveBeenCalledWith(a);
  });
});

describe('exchanging the stored device token', () => {
  it('enters the session with the fresh user', async () => {
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });
    const { state } = await boot();
    expect(state.entered?.user).toEqual({ id: 'u1', username: 'max' });
    expect(state.entered?.token).toBe('live');
  });

  it('FORGETS an account whose credential the server rejected', async () => {
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });
    const { state } = await boot({
      makeClient: withAccounts({
        exchangeToken: async () => {
          throw new KromaApiError(401, 'unauthorized', { error: 'revoked' });
        },
      }),
    });
    expect(state.forgotten).toEqual([['https://attic', 'u1']]);
    expect(state.signedOut).toBe(1);
  });

  it('KEEPS a PIN-locked account, which answers 401 too', async () => {
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });
    const { state } = await boot({
      makeClient: withAccounts({
        exchangeToken: async () => {
          throw new KromaApiError(401, 'pin required', { pinRequired: true });
        },
      }),
    });
    expect(state.forgotten).toEqual([]);
    expect(state.signedOut).toBe(1);
  });

  it('records that the profile is PIN-locked, since the cached user may not say so', async () => {
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });
    const { state } = await boot({
      makeClient: withAccounts({
        exchangeToken: async () => {
          throw new KromaApiError(401, 'pin required', { pinRequired: true });
        },
      }),
    });
    const written = state.persisted.at(-1);
    expect(written?.[0]?.user.hasPin).toBe(true);
  });

  it('marks only the account that answered', async () => {
    const other = account({ serverUrl: 'https://salon', user: { id: 'u9', username: 'other' } });
    loadAccounts.mockResolvedValue([account(), other]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });
    const { state } = await boot({
      makeClient: withAccounts({
        exchangeToken: async () => {
          throw new KromaApiError(401, 'pin required', { pinRequired: true });
        },
      }),
    });
    const written = state.persisted.at(-1);
    expect(written?.find((a) => a.user.id === 'u9')?.user.hasPin).toBeFalsy();
  });

  it('stays signed in with the cached profile when the network is unreachable', async () => {
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });

    const { state } = await boot({
      makeClient: withAccounts({
        exchangeToken: async () => {
          throw new TypeError('Network request failed');
        },
      }),
    });

    expect(state.offline).toEqual([account()]);
    expect(state.entered).toBeNull();
    expect(state.signedOut).toBe(0);
    expect(state.forgotten).toEqual([]);
  });

  it('stays signed in when the server answers with an outage', async () => {
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });

    const { state } = await boot({
      makeClient: withAccounts({
        exchangeToken: async () => {
          throw new KromaApiError(502, 'bad gateway');
        },
      }),
    });

    expect(state.offline).toEqual([account()]);
    expect(state.signedOut).toBe(0);
    expect(state.forgotten).toEqual([]);
  });

  it('reopens a PIN-locked profile that was left open when the server is unreachable', async () => {
    loadAccounts.mockResolvedValue([
      account({ user: { id: 'u1', username: 'max', hasPin: true } }),
    ]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });

    const { state } = await boot({
      makeClient: withAccounts({
        exchangeToken: async () => {
          throw new TypeError('Network request failed');
        },
      }),
    });

    expect(state.offline[0]?.user).toEqual({ id: 'u1', username: 'max', hasPin: true });
    expect(state.signedOut).toBe(0);
  });

  it('stays signed in when the server never answers', async () => {
    vi.useFakeTimers();
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });
    const { d, state } = deps({
      makeClient: withAccounts({ exchangeToken: () => new Promise(() => undefined) }),
    });

    renderHook(() => useBootRestore(d));
    await vi.advanceTimersByTimeAsync(4_999);
    const before = state.offline.length;
    await vi.advanceTimersByTimeAsync(1);

    expect(before).toBe(0);
    expect(state.offline).toEqual([account()]);
    expect(state.signedOut).toBe(0);
  });

  it('keeps the account when the server refuses for another reason', async () => {
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });

    const { state } = await boot({
      makeClient: withAccounts({
        exchangeToken: async () => {
          throw new KromaApiError(429, 'slow down', { retryAfter: 30 });
        },
      }),
    });

    expect(state.forgotten).toEqual([]);
    expect(state.signedOut).toBe(1);
  });

  it('forgets an account the server tagged as a dead token', async () => {
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });

    const { state } = await boot({
      makeClient: withAccounts({
        exchangeToken: async () => {
          throw new KromaApiError(403, 'refused', { tokenInvalid: true });
        },
      }),
    });

    expect(state.forgotten).toEqual([['https://attic', 'u1']]);
    expect(state.entered).toBeNull();
  });

  it('falls back to the account’s own server after a refused resume', async () => {
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });

    const { state } = await boot({
      makeClient: withAccounts({
        exchangeToken: async () => {
          throw new KromaApiError(401, 'unauthorized', { tokenInvalid: true });
        },
      }),
    });

    expect(state.serverUrl).toBe('https://attic');
  });
});

describe('the dev rig', () => {
  it('does nothing in a release build', async () => {
    vi.stubGlobal('__DEV__', false);
    vi.stubEnv('EXPO_PUBLIC_KROMA_SERVER', 'https://rig.local');
    vi.stubEnv('EXPO_PUBLIC_KROMA_DEV_LOGIN', 'dev:hunter2');
    const { state } = await boot();
    expect(state.entered).toBeNull();
    expect(state.signedOut).toBe(1);
  });

  it('signs in automatically on a fresh dev install', async () => {
    vi.stubGlobal('__DEV__', true);
    vi.stubEnv('EXPO_PUBLIC_KROMA_SERVER', 'https://rig.local');
    vi.stubEnv('EXPO_PUBLIC_KROMA_DEV_LOGIN', 'dev:hunter2');
    const { state } = await boot();
    expect(state.entered).toMatchObject({ url: 'https://rig.local', accessToken: 'dev-access' });
  });

  it('does NOT auto-login over accounts the device already has', async () => {
    vi.stubGlobal('__DEV__', true);
    vi.stubEnv('EXPO_PUBLIC_KROMA_SERVER', 'https://rig.local');
    vi.stubEnv('EXPO_PUBLIC_KROMA_DEV_LOGIN', 'dev:hunter2');
    loadAccounts.mockResolvedValue([account()]);
    const { state } = await boot();
    expect(state.entered).toBeNull();
    expect(state.serverUrl).toBe('https://rig.local');
  });

  it('falls through to the normal flow when the rig login fails', async () => {
    vi.stubGlobal('__DEV__', true);
    vi.stubEnv('EXPO_PUBLIC_KROMA_SERVER', 'https://rig.local');
    vi.stubEnv('EXPO_PUBLIC_KROMA_DEV_LOGIN', 'dev:hunter2');
    const { state } = await boot({
      makeClient: withAccounts({
        login: async () => {
          throw new Error('rig is down');
        },
      }),
    });
    expect(state.entered).toBeNull();
    expect(state.signedOut).toBe(1);
  });

  it('reads a rig credential with no password as an empty one', async () => {
    vi.stubGlobal('__DEV__', true);
    vi.stubEnv('EXPO_PUBLIC_KROMA_SERVER', 'https://rig.local');
    vi.stubEnv('EXPO_PUBLIC_KROMA_DEV_LOGIN', 'dev');
    const login = vi.fn(async () => ({
      accessToken: 'dev-access',
      token: 'dev-live',
      user: { id: 'dev' },
    }));

    const { d } = deps({ makeClient: withAccounts({ login }) });
    renderHook(() => useBootRestore(d));

    await waitFor(() => expect(login).toHaveBeenCalledWith('dev', ''));
  });

  it('needs BOTH the server and the credentials', async () => {
    vi.stubGlobal('__DEV__', true);
    vi.stubEnv('EXPO_PUBLIC_KROMA_SERVER', 'https://rig.local');
    vi.stubEnv('EXPO_PUBLIC_KROMA_DEV_LOGIN', '');
    const { state } = await boot();
    expect(state.entered).toBeNull();
    expect(state.serverUrl).toBe('https://rig.local');
  });
});

describe('leaving before the restore finishes', () => {
  it('runs once per mount, not once per render', async () => {
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });
    const { d, state } = deps();
    const { rerender } = renderHook(() => useBootRestore(d));
    await waitFor(() => expect(state.entered).not.toBeNull());

    rerender();
    rerender();
    expect(loadAccounts).toHaveBeenCalledOnce();
  });

  it('does not enter the session when the exchange lands after unmount', async () => {
    const gate = deferred<{ token: string; user: { id: string } }>();
    const exchangeToken = vi.fn(() => gate.promise);
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });

    const { d, state } = deps({ makeClient: withAccounts({ exchangeToken }) });
    const { unmount } = renderHook(() => useBootRestore(d));
    await waitFor(() => expect(exchangeToken).toHaveBeenCalled());

    unmount();
    gate.resolve({ token: 'live', user: { id: 'u1' } });
    await flush();

    expect(state.entered).toBeNull();
    expect(state.signedOut).toBe(0);
  });

  it('does not sign out when the exchange FAILS after unmount', async () => {
    const gate = deferred<never>();
    const exchangeToken = vi.fn(() => gate.promise);
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });

    const { d, state } = deps({ makeClient: withAccounts({ exchangeToken }) });
    const { unmount } = renderHook(() => useBootRestore(d));
    await waitFor(() => expect(exchangeToken).toHaveBeenCalled());

    unmount();
    gate.reject(new KromaApiError(401, 'unauthorized', { error: 'revoked' }));
    await flush();

    expect(state.signedOut).toBe(0);
    expect(state.forgotten).toEqual([]);
  });

  it('does not resume when the biometric prompt answers after unmount', async () => {
    const gate = deferred<boolean>();
    passBootBiometricGate.mockReturnValue(gate.promise);
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });

    const { d, state } = deps();
    const { unmount } = renderHook(() => useBootRestore(d));
    await waitFor(() => expect(passBootBiometricGate).toHaveBeenCalled());

    unmount();
    gate.resolve(true);
    await flush();

    expect(state.entered).toBeNull();
    expect(state.signedOut).toBe(0);
  });

  it('does not enter a dev session that logged in after unmount', async () => {
    vi.stubGlobal('__DEV__', true);
    vi.stubEnv('EXPO_PUBLIC_KROMA_SERVER', 'https://rig.local');
    vi.stubEnv('EXPO_PUBLIC_KROMA_DEV_LOGIN', 'dev:hunter2');
    const gate = deferred<{ accessToken: string; token: string; user: { id: string } }>();
    const login = vi.fn(() => gate.promise);

    const { d, state } = deps({ makeClient: withAccounts({ login }) });
    const { unmount } = renderHook(() => useBootRestore(d));
    await waitFor(() => expect(login).toHaveBeenCalled());

    unmount();
    gate.resolve({ accessToken: 'dev-access', token: 'dev-live', user: { id: 'dev' } });
    await flush();

    expect(state.entered).toBeNull();
    expect(state.signedOut).toBe(0);
  });

  it('writes nothing after unmount', async () => {
    // A holder: TypeScript takes a `let` assigned in a callback for null.
    const release: { fire: (() => void) | null } = { fire: null };
    const gate = new Promise<void>((resolve) => {
      release.fire = resolve;
    });
    loadAccounts.mockImplementation(async () => {
      await gate;
      return [account()];
    });
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });

    const { d, state } = deps();
    const { unmount } = renderHook(() => useBootRestore(d));
    unmount();
    release.fire?.();
    await new Promise((r) => setTimeout(r, 10));

    expect(state.hydratedAccounts).toBeNull();
    expect(state.entered).toBeNull();
    expect(state.signedOut).toBe(0);
  });
});

it('passes the media ticket to the new session client on resume', async () => {
  loadAccounts.mockResolvedValue([account()]);
  loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });
  const { state } = await boot({
    makeClient: withAccounts({
      exchangeToken: async () => ({
        token: 'session',
        mediaTicket: 'ticket-for-this-root',
        user: account().user,
      }),
    }),
  });
  expect(state.entered).toMatchObject({ token: 'session', mediaTicket: 'ticket-for-this-root' });
});
