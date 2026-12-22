// @vitest-environment jsdom

import type { KromaEventsOptions } from '@kromatv/client/events';
import { createQueryClient } from '@kromatv/client/query';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deferred } from '#mobile/lib/deferred.fixture';
import {
  useArchivedNotifications,
  useMarkSeen,
  useNotificationStream,
  useNotifications,
  useRefreshNotifications,
  useUnreadCount,
  useUnseenCount,
} from './notifications.hook';

const SERVER = 'https://kroma.test';

interface Stream extends KromaEventsOptions {
  url: string;
  state: 'made' | 'open' | 'closed';
}

const home = vi.hoisted(
  (): {
    status: string;
    streams: Stream[];
    asked: string[];
    inbox: { unread: number; unseen?: number };
    refusal: Promise<void> | null;
  } => ({ status: 'signedIn', streams: [], asked: [], inbox: { unread: 3 }, refusal: null }),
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
    if (method === 'POST' && home.refusal) {
      await home.refusal;
      return new Response('unknown', { status: 404 });
    }
    const body =
      method === 'POST' ? { unread: 3, unseen: 0 } : { notifications: [], ...home.inbox };
    return Response.json(body);
  },
});

vi.mock('#mobile/lib/session', () => ({
  useClient: () => client,
  useSession: () => ({ status: home.status, client: home.status === 'none' ? null : client }),
}));

const INBOX = 'GET /notifications';

function hook<T>(use: () => T) {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(use, {
    wrapper: ({ children }: Readonly<{ children: ReactNode }>) => (
      <QueryClientProvider client={cache}>{children}</QueryClientProvider>
    ),
  });
}

beforeEach(() => {
  Object.assign(home, {
    status: 'signedIn',
    streams: [],
    asked: [],
    inbox: { unread: 3, unseen: 2 },
    refusal: null,
  });
});

afterEach(cleanup);

describe('the counts', () => {
  it('are nothing until the server says', async () => {
    const { result } = hook(() => [useUnreadCount(), useUnseenCount()]);

    expect(result.current).toEqual([0, 0]);
    await waitFor(() => expect(result.current).toEqual([3, 2]));
    expect(home.asked).toEqual([INBOX]);
  });

  it('call every unread row unseen on a server too old to tell', async () => {
    home.inbox = { unread: 3 };

    const { result } = hook(useUnseenCount);

    await waitFor(() => expect(result.current).toBe(3));
  });
});

describe('the bell cleared', () => {
  it('counts nothing at once and tells the server', async () => {
    const { result } = hook(() => ({ unseen: useUnseenCount(), clear: useMarkSeen() }));
    await waitFor(() => expect(result.current.unseen).toBe(2));
    home.inbox = { unread: 3, unseen: 0 };

    act(() => result.current.clear());

    await waitFor(() => expect(result.current.unseen).toBe(0));
    await waitFor(() => expect(home.asked).toEqual([INBOX, 'POST /notifications/seen', INBOX]));
  });

  it('shows the count of a server that refused again', async () => {
    const { promise, resolve } = deferred();
    home.refusal = promise;
    const { result } = hook(() => ({ unseen: useUnseenCount(), clear: useMarkSeen() }));
    await waitFor(() => expect(result.current.unseen).toBe(2));

    act(() => result.current.clear());

    await waitFor(() => expect(result.current.unseen).toBe(0));
    resolve();

    await waitFor(() => expect(result.current.unseen).toBe(2));
  });

  it('asks nothing while nothing is new', async () => {
    home.inbox = { unread: 3, unseen: 0 };
    const { result } = hook(() => ({ unread: useUnreadCount(), clear: useMarkSeen() }));
    await waitFor(() => expect(result.current.unread).toBe(3));

    await act(async () => result.current.clear());

    expect(home.asked).toEqual([INBOX]);
  });

  it('asks nothing before the inbox was read', async () => {
    const { result } = hook(useMarkSeen);

    await act(async () => result.current());

    expect(home.asked).toEqual([]);
  });
});

describe('the lists', () => {
  it('ask for the inbox again on demand', async () => {
    const { result } = hook(() => ({
      inbox: useNotifications(),
      again: useRefreshNotifications(),
    }));
    await waitFor(() => expect(result.current.inbox.data?.unread).toBe(3));

    act(() => result.current.again());

    await waitFor(() => expect(home.asked).toEqual([INBOX, INBOX]));
  });

  it('ask for the archive only of a server that keeps one', async () => {
    const { result } = hook(() => [
      useArchivedNotifications(false),
      useArchivedNotifications(true),
    ]);

    await waitFor(() => expect(result.current[1]?.data).toBeDefined());

    expect(home.asked).toEqual(['GET /notifications?archived=true']);
  });
});

describe('the stream', () => {
  it('is open while signed in and closed on the way out', () => {
    const { rerender } = hook(useNotificationStream);
    const opened = home.streams.map(({ url, state }) => ({ url, state }));

    home.status = 'signedOut';
    rerender();

    expect(opened).toEqual([{ url: SERVER, state: 'open' }]);
    expect(home.streams.map(({ state }) => state)).toEqual(['closed']);
  });

  it.each(['signedOut', 'none'])('is not opened while %s', (status) => {
    home.status = status;

    hook(useNotificationStream);

    expect(home.streams).toEqual([]);
  });

  it('signs with the bearer of the session, renewed when it lapses', async () => {
    vi.spyOn(client, 'refreshSession').mockResolvedValue('renewed');
    hook(useNotificationStream);
    const [stream] = home.streams;

    const bearer = await stream?.refresh?.();

    expect(stream?.token?.()).toBe(client.sessionToken);
    expect(bearer).toBe('renewed');
  });

  it('moves the bell to the counts it carries', async () => {
    const { result } = hook(() => {
      useNotificationStream();
      return useUnseenCount();
    });
    await waitFor(() => expect(result.current).toBe(2));
    home.inbox = { unread: 9, unseen: 7 };

    act(() => home.streams[0]?.onEvent?.({ type: 'notification.read', unread: 9, unseen: 7 }));

    await waitFor(() => expect(result.current).toBe(7));
  });
});
