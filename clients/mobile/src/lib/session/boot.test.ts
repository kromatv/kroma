// @vitest-environment jsdom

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
  const opened: Account[] = [];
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
    } | null,
    opened,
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
        login: vi.fn(async () => ({
          accessToken: 'dev-access',
          token: 'dev-live',
          user: { id: 'dev', username: 'dev' },
        })),
      }),
    ),
    enterSession: (entry: NonNullable<typeof state.entered>) => {
      state.entered = entry;
    },
    openKept: async (a: Account) => {
      opened.push(a);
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
    await waitFor(() => expect(state.opened).toHaveLength(1));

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
    expect(state.opened).toEqual([]);
    expect(state.signedOut).toBe(1);
  });
});

describe('the standalone biometric lock', () => {
  it('resumes when the prompt passes', async () => {
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });
    const { state } = await boot();
    expect(state.opened).toEqual([account()]);
  });

  it('REFUSES the resume when the prompt fails', async () => {
    passBootBiometricGate.mockResolvedValue(false);
    loadAccounts.mockResolvedValue([account()]);
    loadActive.mockResolvedValue({ serverUrl: 'https://attic', userId: 'u1' });
    const { state } = await boot();
    expect(state.opened).toEqual([]);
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
    await waitFor(() => expect(state.opened).toHaveLength(1));

    rerender();
    rerender();
    expect(loadAccounts).toHaveBeenCalledOnce();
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

    expect(state.opened).toEqual([]);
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
    expect(state.opened).toEqual([]);
    expect(state.signedOut).toBe(0);
  });
});
