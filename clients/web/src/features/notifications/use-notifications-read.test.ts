// @vitest-environment jsdom
import { NotificationId, type NotificationsView } from '@kromatv/client/notifications';
import { useQuery } from '@tanstack/react-query';
import { act, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { arrived } from '#web/features/notifications/notification.fixture';
import {
  BASE_URL,
  client,
  H,
  inbox,
  installHarness,
  type Listener,
  listNotifications,
  markNotificationsRead,
  markNotificationsUnread,
  render,
} from '#web/features/notifications/use-notifications.fixture';

vi.mock('@kromatv/core', async (importOriginal) => {
  class KromaEvents {
    private readonly self: { url: string; emit: Listener; closed: boolean };
    constructor(url: string, opts: { onEvent: Listener }) {
      this.self = { url, emit: opts.onEvent, closed: false };
    }
    connect() {
      H.streams.push(this.self);
    }
    close() {
      this.self.closed = true;
    }
  }
  return { ...(await importOriginal<typeof import('@kromatv/core')>()), KromaEvents };
});

vi.mock('#web/shared/lib/connection/api', () => ({
  apiBase: () => BASE_URL,
  kromaClient: () => client,
  toMovieView: (v: unknown) => v,
  toShowView: (v: unknown) => v,
}));
vi.mock('#web/shared/lib/providers/web-runtime', async (importOriginal) => {
  const original = await importOriginal<typeof import('#web/shared/lib/providers/web-runtime')>();
  const { createWebTestRuntime } = await import('#web/shared/lib/providers/web-runtime.fixture');
  const { QueryClient } =
    await vi.importActual<typeof import('@tanstack/react-query')>('@tanstack/react-query');
  const queryCache = new QueryClient();
  const runtime = createWebTestRuntime(client, () => queryCache);
  return { ...original, useWebRuntime: () => runtime, useKromaClient: () => runtime.client };
});

const { useReadState } = await import('#web/features/notifications/use-notifications.hook');
const { createQueries } = await import('#web/shared/lib/catalog/queries');
const { createWebTestClient } = await import('#web/shared/lib/providers/web-runtime.fixture');
const { userQueries } = createQueries(createWebTestClient(client));

installHarness();

const A = NotificationId.parse('a');

describe('moving one row between read and unread', () => {
  it('answers in the frame it was pressed, then settles from the server', async () => {
    const key = userQueries.notifications().queryKey;
    listNotifications.mockReturnValue(new Promise(() => {}));
    H.client.setQueryData(key, inbox(arrived('a'), arrived('b')));
    const { result } = render(() => useReadState());

    act(() => result.current.markRead(A));
    expect(H.client.getQueryData<NotificationsView>(key)?.unread).toBe(1);
    expect(markNotificationsRead).toHaveBeenCalledWith(['a']);

    act(() => result.current.markUnread(A));
    expect(H.client.getQueryData<NotificationsView>(key)?.unread).toBe(2);
    expect(markNotificationsUnread).toHaveBeenCalledWith(['a']);
  });

  it('survives the refetch that follows, in both directions', async () => {
    const row = arrived('a');
    const flip = ({ read }: { read: boolean }) => {
      row.read = read;
      return Promise.resolve({ unread: read ? 0 : 1 });
    };
    listNotifications.mockImplementation(() => Promise.resolve(inbox({ ...row })));
    markNotificationsRead.mockImplementation(() => flip({ read: true }));
    markNotificationsUnread.mockImplementation(() => flip({ read: false }));

    const { result } = render(() => ({
      ...useReadState(),
      inbox: useQuery(userQueries.notifications()).data,
    }));
    await waitFor(() => expect(result.current.inbox?.notifications[0]?.read).toBe(false));

    await act(async () => result.current.markRead(A));
    await waitFor(() => expect(result.current.inbox?.notifications[0]?.read).toBe(true));
    expect(result.current.inbox?.unread).toBe(0);

    await act(async () => result.current.markUnread(A));
    await waitFor(() => expect(result.current.inbox?.notifications[0]?.read).toBe(false));
    expect(result.current.inbox?.unread).toBe(1);
  });

  it('puts a rejected write back at once rather than leaving the dot wrong', async () => {
    const key = userQueries.notifications().queryKey;
    listNotifications.mockReturnValue(new Promise(() => {}));
    markNotificationsUnread.mockRejectedValue(new Error('no such route'));
    H.client.setQueryData(key, inbox(arrived('a', { read: true })));
    const { result } = render(() => useReadState());

    await act(async () => result.current.markUnread(A));
    await waitFor(() =>
      expect(H.client.getQueryData<NotificationsView>(key)?.notifications[0]?.read).toBe(true),
    );
    expect(H.client.getQueryData<NotificationsView>(key)?.unread).toBe(0);
  });
});
