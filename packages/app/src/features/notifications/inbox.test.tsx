import { createQueryClient } from '@kromatv/client/query';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useInboxCount, useMarkInboxSeen } from './inbox.hook';

const SERVER = 'https://kroma.test';

const home = vi.hoisted(
  (): {
    asked: string[];
    inbox: { unread: number; unseen?: number };
    refuses: boolean;
    refuse: () => void;
  } => ({ asked: [], inbox: { unread: 3 }, refuses: false, refuse: () => undefined }),
);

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

beforeEach(() => {
  Object.assign(home, {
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
