// @vitest-environment jsdom

import type { QueryClient as Kroma } from '@kromatv/client/query';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useBackOnScreen } from './back-on-screen.hook';
import { appIs } from './phone-screen.fixture';
import { makeClient, person, resetServers, sentTo, serve } from './session/home-servers.fixture';

const ATTIC = 'https://attic';
const START = new Date('2026-12-29T08:00:00Z').getTime();
const MINUTE = 60_000;

const signedIn = () => {
  const client = makeClient(ATTIC);
  client.setAuthToken('old');
  client.setRefreshHandler(async () => {
    const { token } = await client.accounts.exchangeToken('access');
    return token;
  });
  return client;
};

function phoneWith(client: Kroma | null) {
  const read = vi.fn(async () => 'page');
  const queries = new QueryClient({ defaultOptions: { queries: { staleTime: 5 * MINUTE } } });
  const wrapper = ({ children }: Readonly<{ children: ReactNode }>) => (
    <QueryClientProvider client={queries}>{children}</QueryClientProvider>
  );
  const usePage = () => {
    useBackOnScreen(client);
    return useQuery({ queryKey: ['page'], queryFn: read }).data;
  };
  return { read, ...renderHook(usePage, { wrapper }) };
}

function awayFor(minutes: number) {
  act(() => appIs('hidden'));
  vi.setSystemTime(Date.now() + minutes * MINUTE);
  act(() => appIs('visible'));
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: START });
  resetServers();
  serve(`POST ${ATTIC}/auth/token`, { json: { token: 'fresh', user: person('mia') } });
  appIs('visible');
});

describe('coming back to the app', () => {
  it('reads what is on the screen again once it is old', async () => {
    const { read, result } = phoneWith(signedIn());
    await waitFor(() => expect(result.current).toBe('page'));

    awayFor(6);

    expect(read).toHaveBeenCalledTimes(2);
  });

  it('reads it again after no more than a minute away', async () => {
    const { read, result } = phoneWith(signedIn());
    await waitFor(() => expect(result.current).toBe('page'));
    vi.setSystemTime(START + 10 * MINUTE);

    awayFor(1);

    expect(read).toHaveBeenCalledTimes(2);
  });

  it('asks nothing again for a page read a moment ago', async () => {
    const { read, result } = phoneWith(signedIn());
    await waitFor(() => expect(result.current).toBe('page'));

    awayFor(2);

    expect(read).toHaveBeenCalledOnce();
  });

  it('asks nothing after a glance at another app', async () => {
    const { read, result } = phoneWith(signedIn());
    await waitFor(() => expect(result.current).toBe('page'));
    vi.setSystemTime(START + 10 * MINUTE);

    awayFor(0.5);

    expect(read).toHaveBeenCalledOnce();
  });

  it('renews a bearer about to run out, once, before anything spends it', async () => {
    const client = signedIn();
    phoneWith(client);

    awayFor(56);
    const spendable = client.hasAuth;
    await waitFor(() => expect(client.sessionToken).toBe('fresh'));

    expect(spendable).toBe(false);
    expect(sentTo(`POST ${ATTIC}/auth/token`)).toHaveLength(1);
  });

  it('keeps a bearer that still has time', () => {
    const client = signedIn();
    phoneWith(client);

    awayFor(55);

    expect(client.sessionToken).toBe('old');
    expect(sentTo(`POST ${ATTIC}/auth/token`)).toEqual([]);
  });

  it('asks nothing with nobody signed in', async () => {
    const { read, result } = phoneWith(null);
    await waitFor(() => expect(result.current).toBe('page'));

    awayFor(90);

    expect(read).toHaveBeenCalledOnce();
  });
});
