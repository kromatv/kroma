import { createQueryClient } from '@kromatv/client/query';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  useArchivedNotifications,
  useNotificationStream,
  useNotifications,
  useRefreshNotifications,
} from './notifications.hook';

const home = vi.hoisted(() => {
  const session: { status: string; user: { id: string } | null } = { status: '', user: null };
  const asked: string[] = [];
  return { session, asked, streams: new Set<string>() };
});

vi.mock('@kromatv/client/events', () => ({
  KromaEvents: class {
    constructor(private readonly url: string) {}
    connect() {
      home.streams.add(this.url);
    }
    close() {
      home.streams.delete(this.url);
    }
  },
}));

const client = createQueryClient({
  baseUrl: 'https://kroma.test',
  fetch: async (input) => {
    const { pathname, search } = new URL(input instanceof Request ? input.url : String(input));
    home.asked.push(`${pathname}${search}`);
    return Response.json({ notifications: [], unread: 3 });
  },
});

vi.mock('#mobile/lib/session', () => ({
  useClient: () => client,
  useSession: () => ({ ...home.session, client }),
}));

function hook<T>(use: () => T) {
  const cache = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return renderHook(use, {
    wrapper: ({ children }: Readonly<{ children: ReactNode }>) => (
      <QueryClientProvider client={cache}>{children}</QueryClientProvider>
    ),
  });
}

beforeEach(() => {
  Object.assign(home.session, { status: 'signedIn', user: { id: 'ana' } });
  home.asked.length = 0;
  home.streams.clear();
});

describe('the lists', () => {
  it('ask for the inbox again on demand', async () => {
    const { result } = hook(() => ({
      inbox: useNotifications(),
      again: useRefreshNotifications(),
    }));
    await waitFor(() => expect(result.current.inbox.data?.unread).toBe(3));

    act(() => result.current.again());

    await waitFor(() => expect(home.asked).toEqual(['/api/notifications', '/api/notifications']));
  });

  it('ask for the archive only of a server that keeps one', async () => {
    const { result } = hook(() => [
      useArchivedNotifications(false),
      useArchivedNotifications(true),
    ]);

    await waitFor(() => expect(result.current[1]?.data).toBeDefined());

    expect(home.asked).toEqual(['/api/notifications?archived=true']);
  });
});

describe('the stream', () => {
  it.each([
    ['open while signed in', { status: 'signedIn' }, 1],
    ['closed while nobody is signed in', { status: 'signedOut' }, 0],
    ['closed until the account is known', { user: null }, 0],
  ])('is %s', (_, session, open) => {
    Object.assign(home.session, session);

    hook(useNotificationStream);

    expect(home.streams.size).toBe(open);
  });
});
