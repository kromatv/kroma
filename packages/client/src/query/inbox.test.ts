import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { ServerEvent } from '../api/events';
import type { NotificationsView } from '../api/notifications';
import { inboxListener } from './inbox';

const KEY = ['kroma', 'http://h', 'notifications', 'list'];

function cached(view?: NotificationsView) {
  const cache = new QueryClient();
  if (view) {
    cache.setQueryData(KEY, view);
  }
  const refetch = vi.spyOn(cache, 'invalidateQueries');
  return { cache, refetch, listen: inboxListener(cache, KEY) };
}

const inbox = (): NotificationsView => ({
  notifications: [],
  unread: 5,
  unseen: 2,
  canArchive: true,
});

const frame = (event: object) => ServerEvent.parse(event);

describe('inboxListener', () => {
  it('moves the badge to the counts a new row carries and refetches the list', () => {
    const { cache, refetch, listen } = cached(inbox());

    listen(frame({ type: 'notification.created', id: 'n2', unread: 6, unseen: 3 }));

    expect(cache.getQueryData(KEY)).toMatchObject({ unread: 6, unseen: 3 });
    expect(refetch).toHaveBeenCalledWith({ queryKey: KEY, refetchType: 'active' });
  });

  it('reads the unread count for the badge from a server that sends no unseen one', () => {
    const { cache, listen } = cached(inbox());

    listen(frame({ type: 'notification.read', unread: 4 }));

    expect(cache.getQueryData(KEY)).toMatchObject({ unread: 4, unseen: 4 });
  });

  it('writes no inbox that was never fetched', () => {
    const { cache, listen } = cached();

    listen(frame({ type: 'notification.created', id: 'n2', unread: 1 }));

    expect(cache.getQueryData(KEY)).toBeUndefined();
  });

  it('refetches the list when a row changed elsewhere, counts untouched', () => {
    const { cache, refetch, listen } = cached(inbox());

    listen(frame({ type: 'notification.updated', id: 'n1' }));

    expect(cache.getQueryData(KEY)).toMatchObject({ unread: 5, unseen: 2 });
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('leaves the inbox alone for any other frame', () => {
    const { refetch, listen } = cached(inbox());

    listen(frame({ type: 'hello', version: '9' }));

    expect(refetch).not.toHaveBeenCalled();
  });
});
