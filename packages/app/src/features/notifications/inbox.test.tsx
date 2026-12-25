import type { KromaEventsOptions } from '@kromatv/client/events';
import { createQueryClient } from '@kromatv/client/query';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useInboxCount, useInboxStream, useMarkInboxSeen } from './inbox.hook';

const SERVER = 'https://kroma.test';

interface Stream extends KromaEventsOptions {
  url: string;
  state: 'made' | 'open' | 'closed';
}

const home = vi.hoisted(
  (): {
    streams: Stream[];
    asked: string[];
    inbox: { unread: number; unseen?: number };
    refuses: boolean;
    refuse: () => void;
  } => ({ streams: [], asked: [], inbox: { unread: 3 }, refuses: false, refuse: () => undefined }),
);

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
  fetch: async (input, init) => {
    const { pathname, search } = new URL(input instanceof Request ? input.url : String(input));
    const method = input instanceof Request ? input.method : (init?.method ?? 'GET');
    home.asked.push(`${method} ${pathname.replace('/api', '')}${search}`);
    if (method === 'POST' && home.refuses) {
      await new Promise<void>((resolve) => {
        home.refuse = resolve;
      });
      return new Response('unknown', { status: 404 });
    }
    const body =
      method === 'POST' ? { unread: 3, unseen: 0 } : { notifications: [], ...home.inbox };
    return Response.json(body);
  },
});

const INBOX = 'GET /notifications';

const useUnseen = () => useInboxCount(client, 'unseen');

function around() {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: Readonly<{ children: ReactNode }>) => (
    <QueryClientProvider client={cache}>{children}</QueryClientProvider>
  );
}

const hook = <T,>(use: () => T) => renderHook(use, { wrapper: around() });

const signedIn = () =>
  renderHook<void, string | null>((account) => useInboxStream(client, account), {
    wrapper: around(),
    initialProps: 'ana',
  });

beforeEach(() => {
  Object.assign(home, {
    streams: [],
    asked: [],
    inbox: { unread: 3, unseen: 2 },
    refuses: false,
  });
});

describe('the counts', () => {
  it('are nothing until the server says', async () => {
    const { result } = hook(() => [
      useInboxCount(client, 'unread'),
      useInboxCount(client, 'unseen'),
    ]);

    expect(result.current).toEqual([0, 0]);
    await waitFor(() => expect(result.current).toEqual([3, 2]));
    expect(home.asked).toEqual([INBOX]);
  });

  it('call every unread row unseen on a server too old to tell', async () => {
    home.inbox = { unread: 3 };

    const { result } = hook(useUnseen);

    await waitFor(() => expect(result.current).toBe(3));
  });
});

describe('the bell cleared', () => {
  it('counts nothing at once and tells the server', async () => {
    const { result } = hook(() => ({ unseen: useUnseen(), clear: useMarkInboxSeen(client) }));
    await waitFor(() => expect(result.current.unseen).toBe(2));
    home.inbox = { unread: 3, unseen: 0 };

    act(() => result.current.clear());

    await waitFor(() => expect(result.current.unseen).toBe(0));
    await waitFor(() => expect(home.asked).toEqual([INBOX, 'POST /notifications/seen', INBOX]));
  });

  it('shows the count of a server that refused again', async () => {
    home.refuses = true;
    const { result } = hook(() => ({ unseen: useUnseen(), clear: useMarkInboxSeen(client) }));
    await waitFor(() => expect(result.current.unseen).toBe(2));

    act(() => result.current.clear());

    await waitFor(() => expect(result.current.unseen).toBe(0));
    home.refuse();

    await waitFor(() => expect(result.current.unseen).toBe(2));
  });

  it('asks nothing while nothing is new', async () => {
    home.inbox = { unread: 3, unseen: 0 };
    const { result } = hook(() => ({
      unread: useInboxCount(client, 'unread'),
      clear: useMarkInboxSeen(client),
    }));
    await waitFor(() => expect(result.current.unread).toBe(3));

    await act(async () => result.current.clear());

    expect(home.asked).toEqual([INBOX]);
  });

  it('asks nothing before the inbox was read', async () => {
    const { result } = hook(() => useMarkInboxSeen(client));

    await act(async () => result.current());

    expect(home.asked).toEqual([]);
  });
});

describe('the stream', () => {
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
    hook(() => useInboxStream(null, 'ana'));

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
      useInboxStream(client, 'ana');
      return useUnseen();
    });
    await waitFor(() => expect(result.current).toBe(2));
    home.inbox = { unread: 9, unseen: 7 };

    act(() => home.streams[0]?.onEvent?.({ type: 'notification.read', unread: 9, unseen: 7 }));

    await waitFor(() => expect(result.current).toBe(7));
  });
});
