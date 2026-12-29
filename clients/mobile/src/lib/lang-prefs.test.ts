// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const useSharedLangPrefs = vi.hoisted(() =>
  vi.fn((received: unknown) => {
    shared.host = received as Host;
    return { audio: null, subtitle: null };
  }),
);
const shared = { host: null as Host | null };

interface Host {
  user: { id: string; audioLang?: string | null } | null;
  updateUser(patch: Record<string, unknown>): void;
  updateAccount(patch: Record<string, unknown>): Promise<unknown>;
}

vi.mock('@kromatv/core/react', () => ({ useLangPrefs: useSharedLangPrefs }));

const session = vi.hoisted(() => ({
  user: null as { id: string } | null,
  setUser: vi.fn(),
  updateAccount: vi.fn(async () => ({})),
}));

vi.mock('#mobile/lib/session', () => ({
  useSession: () => ({ user: session.user, setUser: session.setUser }),
  useClient: () => ({ accounts: { update: session.updateAccount } }),
}));

import { useLangPrefs } from './lang-prefs.hook';
import { unsentPreferences } from './unsent-preferences';

function host(queryClient = new QueryClient()): Host {
  const wrapper = ({ children }: { children?: ReactNode }) =>
    createElement(QueryClientProvider, { client: queryClient }, children);
  renderHook(() => useLangPrefs(), { wrapper });
  if (!shared.host) {
    throw new Error('the shared hook was never called');
  }
  return shared.host;
}

beforeEach(() => {
  shared.host = null;
  session.user = { id: 'u1' };
});

describe('what the binding hands the shared hook', () => {
  it('passes this app’s signed-in user through', () => {
    session.user = { id: 'u7' };
    expect(host().user).toEqual({ id: 'u7' });
  });

  it('passes a null user through rather than inventing one', () => {
    session.user = null;
    expect(host().user).toBeNull();
  });

  it('delegates entirely, keeping one implementation across the clients', () => {
    host();
    expect(useSharedLangPrefs).toHaveBeenCalledOnce();
  });
});

describe('mirroring the choice into the local user', () => {
  it('merges the patch instead of replacing the user', () => {
    session.user = { id: 'u1' };
    host().updateUser({ audioLang: 'fr' });
    expect(session.setUser).toHaveBeenCalledWith({ id: 'u1', audioLang: 'fr' });
  });

  it('lets a later patch win over an earlier one', () => {
    session.user = { id: 'u1', audioLang: 'fr' } as { id: string };
    host().updateUser({ audioLang: 'en' });
    expect(session.setUser).toHaveBeenCalledWith({ id: 'u1', audioLang: 'en' });
  });

  it('does NOTHING when there is no user', () => {
    session.user = null;
    expect(() => host().updateUser({ audioLang: 'fr' })).not.toThrow();
    expect(session.setUser).not.toHaveBeenCalled();
  });
});

describe('writing the choice to the account', () => {
  it('sends the patch to the server', async () => {
    await host().updateAccount({ subtitleLang: 'de' });
    expect(session.updateAccount).toHaveBeenCalledWith({ subtitleLang: 'de' });
  });

  it('keeps it on the phone while the server is out of reach', async () => {
    const queryClient = new QueryClient();
    session.updateAccount.mockRejectedValueOnce(new TypeError('Network request failed'));

    await host(queryClient).updateAccount({ subtitleLanguage: 'de' });

    expect(unsentPreferences(queryClient)).toEqual({ subtitleLanguage: 'de' });
  });

  it('is separate from the mirror, so one cannot stand in for the other', () => {
    const bound = host();
    bound.updateUser({ audioLang: 'fr' });
    expect(session.updateAccount).not.toHaveBeenCalled();

    void bound.updateAccount({ audioLang: 'fr' });
    expect(session.setUser).toHaveBeenCalledOnce();
    expect(session.updateAccount).toHaveBeenCalledOnce();
  });
});
