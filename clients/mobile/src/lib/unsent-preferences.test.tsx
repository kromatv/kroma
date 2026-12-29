import type { KromaClient } from '@kromatv/client';
import { KromaApiError } from '@kromatv/client';
import type { User } from '@kromatv/client/accounts';
import { fakeClient, signedInUser } from '@kromatv/client/test';
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deferred } from './deferred.fixture';
import { sendPreferences, UNSENT_PREFERENCES, unsentPreferences } from './unsent-preferences';

interface Phone {
  client: KromaClient | null;
  user: User | null;
  ready: boolean;
}

const phone = vi.hoisted((): Phone & { setUser: (user: User) => void } => ({
  client: null,
  user: null,
  ready: true,
  setUser: (user) => {
    phone.user = user;
  },
}));
vi.mock('./session', () => ({ useSession: () => phone }));
vi.mock('./offline/offline', async () => {
  const { onlineManager: online } = await import('@tanstack/react-query');
  const { useSyncExternalStore } = await import('react');
  return {
    useKeptReadsReady: () => phone.ready,
    useServerReachable: () =>
      useSyncExternalStore(
        (listener) => online.subscribe(listener),
        () => online.isOnline(),
      ),
  };
});

const { useUnsentPreferences } = await import('./unsent-preferences.hook');

const update = vi.fn();
const client = fakeClient({ accounts: { update } });
const AWAY = new TypeError('Network request failed');

const refused = () => new KromaApiError(400, 'unknown language');

function resending(queryClient: QueryClient) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return renderHook(() => useUnsentPreferences(), { wrapper });
}

beforeEach(() => {
  onlineManager.setOnline(true);
  update.mockReset().mockResolvedValue(signedInUser());
  Object.assign(phone, { client, user: signedInUser({ audioLanguage: 'en' }), ready: true });
});

describe('sending the account a preference', () => {
  it('keeps nothing once the server took it', async () => {
    const queryClient = new QueryClient();

    await sendPreferences(client, queryClient, { audioLanguage: 'fr' });

    expect(update).toHaveBeenCalledWith({ audioLanguage: 'fr' });
    expect(unsentPreferences(queryClient)).toBeNull();
  });

  it('keeps it, and the ones before it, while the server is out of reach', async () => {
    const queryClient = new QueryClient();
    update.mockRejectedValue(AWAY);

    await sendPreferences(client, queryClient, { audioLanguage: 'fr' });
    await sendPreferences(client, queryClient, { subtitleLanguage: null });
    await sendPreferences(client, queryClient, { timeFormat: '24h' });

    const kept = { audioLanguage: 'fr', subtitleLanguage: null, timeFormat: '24h' };
    expect(update).toHaveBeenLastCalledWith(kept);
    expect(unsentPreferences(queryClient)).toEqual(kept);
  });

  it('drops one the server refuses', async () => {
    const queryClient = new QueryClient();
    update.mockRejectedValue(refused());

    await sendPreferences(client, queryClient, { audioLanguage: 'fr' });

    expect(unsentPreferences(queryClient)).toBeNull();
  });

  it('keeps one picked while another was on its way', async () => {
    const queryClient = new QueryClient();
    const first = deferred<User>();
    update.mockReturnValueOnce(first.promise).mockRejectedValue(AWAY);

    const sending = sendPreferences(client, queryClient, { audioLanguage: 'fr' });
    await sendPreferences(client, queryClient, { audioLanguage: 'ja' });
    first.resolve(signedInUser());
    await sending;

    expect(unsentPreferences(queryClient)).toEqual({ audioLanguage: 'ja' });
  });
});

function unsent() {
  const queryClient = new QueryClient();
  queryClient.setQueryData(UNSENT_PREFERENCES, { audioLanguage: 'fr' });
  return queryClient;
}

describe('a language picked with the server out of reach', () => {
  it('wins over the account at the next launch, and is sent', async () => {
    const queryClient = unsent();

    resending(queryClient);

    expect(phone.user?.audioLanguage).toBe('fr');
    expect(update).toHaveBeenCalledWith({ audioLanguage: 'fr' });
    await waitFor(() => expect(unsentPreferences(queryClient)).toBeNull());
  });

  it('is sent once the server answers again', () => {
    onlineManager.setOnline(false);
    resending(unsent());
    const meanwhile = update.mock.calls.length;

    act(() => onlineManager.setOnline(true));

    expect(meanwhile).toBe(0);
    expect(update).toHaveBeenCalledOnce();
  });

  it.each([
    { what: 'nobody is signed in', change: { client: null } },
    { what: 'what the phone kept is not back yet', change: { ready: false } },
  ])('waits while $what', ({ change }) => {
    Object.assign(phone, change);

    resending(unsent());

    expect(update).not.toHaveBeenCalled();
  });

  it('is not made up when there is none', () => {
    resending(new QueryClient());

    expect(update).not.toHaveBeenCalled();
    expect(phone.user?.audioLanguage).toBe('en');
  });
});
