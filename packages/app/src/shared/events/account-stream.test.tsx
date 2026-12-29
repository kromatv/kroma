import type { KromaEventsOptions } from '@kromatv/client/events';
import { createQueryClient } from '@kromatv/client/query';
import { FlagsProvider } from '@kromatv/core/react';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAccountStream } from './account-stream.hook';

const SERVER = 'https://kroma.test';

interface Stream extends KromaEventsOptions {
  url: string;
  state: 'made' | 'open' | 'closed';
}

const home = vi.hoisted((): { streams: Stream[]; inbox: { unread: number; unseen: number } } => ({
  streams: [],
  inbox: { unread: 3, unseen: 2 },
}));

vi.mock('@kromatv/client/events', () => ({
  KromaEvents: class {
    private readonly stream: Stream;
    constructor(url: string, options: KromaEventsOptions) {
      this.stream = { ...options, url, state: 'made' };
      home.streams.push(this.stream);
    }
    connect() {
      this.stream.state = 'open';
    }
    close() {
      this.stream.state = 'closed';
    }
  },
}));

const client = createQueryClient({
  baseUrl: SERVER,
  fetch: async () => Response.json({ notifications: [], ...home.inbox }),
});

function around() {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: Readonly<{ children: ReactNode }>) => (
    <QueryClientProvider client={cache}>
      <FlagsProvider value={{ watchTogether: true }}>{children}</FlagsProvider>
    </QueryClientProvider>
  );
}

const hook = <T,>(use: () => T) => renderHook(use, { wrapper: around() });

const signedIn = () =>
  renderHook<void, string | null>((account) => useAccountStream(client, account), {
    wrapper: around(),
    initialProps: 'ana',
  });

beforeEach(() => {
  Object.assign(home, { streams: [], inbox: { unread: 3, unseen: 2 } });
});

describe('the stream of an account', () => {
  it('is open while somebody is signed in, and closed on their way out', () => {
    const { rerender } = signedIn();
    const opened = home.streams.map(({ url, state }) => ({ url, state }));

    rerender(null);

    expect(opened).toEqual([{ url: SERVER, state: 'open' }]);
    expect(home.streams.map(({ state }) => state)).toEqual(['closed']);
  });

  it('is another one once somebody else signs in', () => {
    const { rerender } = signedIn();

    rerender('ben');

    expect(home.streams.map(({ state }) => state)).toEqual(['closed', 'open']);
  });

  it('is not opened without a server', () => {
    hook(() => useAccountStream(null, 'ana'));

    expect(home.streams).toEqual([]);
  });

  it('signs with the bearer of the session, renewed when it lapses', async () => {
    vi.spyOn(client, 'refreshSession').mockResolvedValue('renewed');
    signedIn();
    const [stream] = home.streams;

    const bearer = await stream?.refresh?.();

    expect(stream?.token?.()).toBe(client.sessionToken);
    expect(bearer).toBe('renewed');
  });

  it('moves the bell to the counts it carries', async () => {
    const { result } = hook(() => {
      useAccountStream(client, 'ana');
      return useQuery(client.query.notifications.list()).data?.unseen;
    });
    await waitFor(() => expect(result.current).toBe(2));
    home.inbox = { unread: 9, unseen: 7 };

    act(() => home.streams[0]?.onEvent?.({ type: 'notification.read', unread: 9, unseen: 7 }));

    await waitFor(() => expect(result.current).toBe(7));
  });

  it('asks for the account again when the features it has moved', () => {
    const refresh = vi.spyOn(client, 'refreshSession').mockResolvedValue('renewed');
    signedIn();
    const [stream] = home.streams;

    stream?.onEvent?.({ type: 'hello', version: '9', flags: { watchTogether: true } });
    const same = refresh.mock.calls.length;
    stream?.onEvent?.({ type: 'hello', version: '9', flags: { watchTogether: false } });

    expect(same).toBe(0);
    expect(refresh).toHaveBeenCalledTimes(1);
  });
});
