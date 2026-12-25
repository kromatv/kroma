// @vitest-environment jsdom
import { UserId } from '@kromatv/client/accounts';
import { NotificationId, type NotificationsView } from '@kromatv/client/notifications';
import { act } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  client,
  expectBadge,
  H,
  installHarness,
  listNotifications,
  markNotificationsRead,
  markNotificationsSeen,
  push,
  render,
  stream,
  useMarkSeen,
  useNotificationStream,
  usePanelState,
  useReadState,
  useUnreadCount,
  useUnseenCount,
  view,
} from '#web/features/notifications/use-notifications.fixture';

const { createQueries } = await import('#web/shared/lib/catalog/queries');
const { createWebTestClient } = await import('#web/shared/lib/providers/web-runtime.fixture');
const { userQueries } = createQueries(createWebTestClient(client));

installHarness();

describe('the unread badge', () => {
  it('reads zero before the inbox has ever loaded', () => {
    const { result } = render(() => useUnreadCount());
    expect(result.current).toBe(0);
  });

  it('reports whatever the inbox fetch returns', async () => {
    listNotifications.mockResolvedValue(view(7));
    const { result } = render(() => useUnreadCount());
    await expectBadge(() => result.current, 7);
  });

  it('follows the inbox rather than latching the first count it saw', async () => {
    listNotifications.mockResolvedValue(view(7));
    const { result } = render(() => useUnreadCount());
    await expectBadge(() => result.current, 7);

    listNotifications.mockResolvedValue(view(2));
    await act(async () => {
      await H.client.invalidateQueries({ queryKey: userQueries.notifications().queryKey });
    });
    await expectBadge(() => result.current, 2);
  });
});

describe('the bell badge', () => {
  it('counts the rows not seen yet, not the unread ones', async () => {
    listNotifications.mockResolvedValue(view(5, 2));
    const { result } = render(() => useUnseenCount());
    await expectBadge(() => result.current, 2);
  });

  it('moves with the unseen count an event carries', async () => {
    listNotifications.mockReturnValue(new Promise(() => {}));
    H.client.setQueryData(userQueries.notifications().queryKey, view(5, 2));
    const { result } = render(() => {
      useNotificationStream();
      return useUnseenCount();
    });

    await push({ type: 'notification.created', unread: 6, unseen: 3 });

    await expectBadge(() => result.current, 3);
  });

  it('takes the unread count from a server that sends no unseen one', async () => {
    listNotifications.mockReturnValue(new Promise(() => {}));
    H.client.setQueryData(userQueries.notifications().queryKey, view(5, 2));
    const { result } = render(() => {
      useNotificationStream();
      return useUnseenCount();
    });

    await push({ type: 'notification.read', unread: 4 });

    await expectBadge(() => result.current, 4);
  });

  it('fetches the inbox again when one of its rows changed elsewhere', async () => {
    listNotifications.mockResolvedValue(view(5, 2));
    const { result } = render(() => {
      useNotificationStream();
      return useUnseenCount();
    });
    await expectBadge(() => result.current, 2);

    listNotifications.mockResolvedValue(view(4, 1));
    await push({ type: 'notification.updated', id: 'n1' });

    await expectBadge(() => result.current, 1);
  });

  it('clears as the panel opens, before the server answers', async () => {
    markNotificationsSeen.mockReturnValue(new Promise(() => {}));
    listNotifications.mockReturnValue(new Promise(() => {}));
    H.client.setQueryData(userQueries.notifications().queryKey, view(5, 2));
    const { result } = render(() => ({ seen: useMarkSeen(), badge: useUnseenCount() }));

    act(() => result.current.seen());

    await expectBadge(() => result.current.badge, 0);
    expect(markNotificationsSeen).toHaveBeenCalledTimes(1);
  });

  it('asks the server nothing when nothing is new', () => {
    H.client.setQueryData(userQueries.notifications().queryKey, view(5, 0));
    const { result } = render(() => useMarkSeen());

    act(() => result.current());

    expect(markNotificationsSeen).not.toHaveBeenCalled();
  });
});

describe('the event stream', () => {
  it('connects to the server the client is signed into', () => {
    render(() => useNotificationStream());
    expect(stream().url).toBe('http://server.test');
  });

  it('moves the badge from the event itself, without waiting for a refetch', async () => {
    listNotifications.mockReturnValue(new Promise(() => {}));
    H.client.setQueryData(userQueries.notifications().queryKey, view(1));
    const { result } = render(() => {
      useNotificationStream();
      return useUnreadCount();
    });
    await expectBadge(() => result.current, 1);

    await push({ type: 'notification.created', unread: 4 });
    await expectBadge(() => result.current, 4);
  });

  it('reacts to a read the same way it reacts to a new one', async () => {
    listNotifications.mockReturnValue(new Promise(() => {}));
    H.client.setQueryData(userQueries.notifications().queryKey, view(5));
    const { result } = render(() => {
      useNotificationStream();
      return useUnreadCount();
    });
    await expectBadge(() => result.current, 5);

    await push({ type: 'notification.read', unread: 2 });
    await expectBadge(() => result.current, 2);
  });

  it('ignores every other kind of server event', async () => {
    listNotifications.mockReturnValue(new Promise(() => {}));
    const key = userQueries.notifications().queryKey;
    H.client.setQueryData(key, view(6));
    const { result } = render(() => {
      useNotificationStream();
      return useUnreadCount();
    });
    await expectBadge(() => result.current, 6);
    const before = H.client.getQueryData(key);

    await push({ type: 'scan.finished', unread: 99 });
    await expectBadge(() => result.current, 6);
    expect(H.client.getQueryData(key)).toBe(before);
  });

  it('does not invent an inbox for a user who has never loaded one', async () => {
    render(() => useNotificationStream());
    await push({ type: 'notification.created', unread: 4 });
    expect(H.client.getQueryData(userQueries.notifications().queryKey)).toBeUndefined();
  });

  it('waits for someone to sign in', () => {
    H.viewer = null;

    render(() => useNotificationStream());

    expect(H.streams).toHaveLength(0);
  });

  it('opens another stream once somebody else signs in', () => {
    const { rerender } = render(() => useNotificationStream());
    const first = stream();

    H.viewer = UserId.parse('ben');
    rerender();

    expect(first.closed).toBe(true);
    expect(H.streams).toHaveLength(2);
  });

  it('closes the stream when the bell unmounts', () => {
    const { unmount } = render(() => useNotificationStream());
    const s = stream();
    expect(s.closed).toBe(false);
    unmount();
    expect(s.closed).toBe(true);
  });
});

describe('the panel latch', () => {
  it('starts closed and unopened, so the inbox is never fetched to draw a bell', () => {
    const { result } = render(() => usePanelState());
    expect(result.current.open).toBe(false);
    expect(result.current.everOpened).toBe(false);
  });

  it('flips both on the click that opens it', () => {
    const { result } = render(() => usePanelState());
    act(() => result.current.show());
    expect(result.current.open).toBe(true);
    expect(result.current.everOpened).toBe(true);
  });

  it('stays latched once closed again', () => {
    const { result } = render(() => usePanelState());
    act(() => result.current.show());
    act(() => result.current.hide());
    expect(result.current.open).toBe(false);
    expect(result.current.everOpened).toBe(true);
  });

  it('closing without ever opening leaves the latch alone', () => {
    const { result } = render(() => usePanelState());
    act(() => result.current.hide());
    expect(result.current.everOpened).toBe(false);
  });
});

describe('a press that lands before the inbox does', () => {
  it('still sends the write, and leaves the empty cache empty', () => {
    const key = userQueries.notifications().queryKey;
    listNotifications.mockReturnValue(new Promise(() => {}));
    const { result } = render(() => useReadState());

    act(() => result.current.markRead(NotificationId.parse('a')));

    expect(H.client.getQueryData<NotificationsView>(key)).toBeUndefined();
    expect(markNotificationsRead).toHaveBeenCalledWith(['a']);
  });
});
