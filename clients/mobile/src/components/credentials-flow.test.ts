import { KromaApiError } from '@kromatv/client';
import { describe, expect, it, vi } from 'vitest';
import {
  type CredentialsDeps,
  openFoundServer,
  openSavedServer,
  signInWithPassword,
} from './credentials-flow';
import type { Phase } from './sign-in-flow';

const URL = 'https://attic';

interface Shown {
  busy: string | null;
  error: string | null;
  phase: Phase;
}

function gate(over: Partial<Pick<CredentialsDeps, 'login'>> & { password?: string } = {}) {
  const shown: Shown = { busy: null, error: 'an older error', phase: { kind: 'server' } };
  const deps = {
    t: (key: string, _vars?: unknown) => key,
    form: {
      password: over.password ?? 'secret',
      setBusy: (busy: string | null) => Object.assign(shown, { busy }),
      setError: (error: string | null) => Object.assign(shown, { error }),
      setPhase: (phase: Phase) => Object.assign(shown, { phase }),
    },
    session: {
      connect: vi.fn(() => Promise.resolve()),
      selectServer: vi.fn(),
      restoreProfiles: vi.fn(),
    },
    login: vi.fn(over.login ?? (() => Promise.resolve())),
    enterApp: vi.fn(),
  };
  return { shown, deps };
}

describe('signing in with a password', () => {
  it('enters the app, and stays busy until the app is there', async () => {
    const { shown, deps } = gate();

    await signInWithPassword(deps, ' ana ');

    expect(deps.login).toHaveBeenCalledWith('ana', 'secret');
    expect(deps.enterApp).toHaveBeenCalledTimes(1);
    expect(shown).toMatchObject({ busy: 'login', error: null });
  });

  it.each([
    { who: ' ', password: 'secret' },
    { who: 'ana', password: '' },
  ])('sends nothing for "$who" with the password "$password"', async ({ who, password }) => {
    const { shown, deps } = gate({ password });

    await signInWithPassword(deps, who);

    expect(deps.login).not.toHaveBeenCalled();
    expect(shown.busy).toBeNull();
  });

  it.each([
    {
      failure: new KromaApiError(401, 'no', { error: 'Account disabled' }),
      said: 'Account disabled',
    },
    { failure: new KromaApiError(401, 'no'), said: 'auth.invalidCredentials' },
    { failure: new TypeError('Network request failed'), said: 'auth.loginFailed' },
  ])('stays on the form saying $said', async ({ failure, said }) => {
    const { shown, deps } = gate({ login: () => Promise.reject(failure) });

    await signInWithPassword(deps, 'ana');

    expect(deps.enterApp).not.toHaveBeenCalled();
    expect(shown).toMatchObject({ busy: null, error: said });
  });
});

describe('opening the form of a server', () => {
  it('selects a server already known', () => {
    const { shown, deps } = gate();

    openSavedServer(deps, URL);

    expect(deps.session.selectServer).toHaveBeenCalledWith(URL);
    expect(shown).toEqual({ busy: null, error: null, phase: { kind: 'form' } });
  });

  it('puts back the profiles taken off the picker of the server picked', () => {
    const { deps } = gate();

    openSavedServer(deps, URL);

    expect(deps.session.restoreProfiles).toHaveBeenCalledExactlyOnceWith(URL);
  });

  it('connects to a server found nearby first', async () => {
    const { shown, deps } = gate();

    const opening = openFoundServer(deps, URL);

    expect(shown).toEqual({ busy: URL, error: null, phase: { kind: 'server' } });
    await opening;
    expect(deps.session.connect).toHaveBeenCalledWith(URL);
    expect(shown).toEqual({ busy: null, error: null, phase: { kind: 'form' } });
  });

  it('stays on the servers when the one found does not answer', async () => {
    const { shown, deps } = gate();
    deps.session.connect.mockRejectedValue(new Error('gone'));

    await openFoundServer(deps, URL);

    expect(shown).toEqual({
      busy: null,
      error: 'connect.serverNotFound',
      phase: { kind: 'server' },
    });
  });
});
