import { KromaApiError } from '@kromatv/client';
import {
  Notification,
  NotificationId,
  type NotificationsView,
} from '@kromatv/client/notifications';
import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it, vi } from 'vitest';
import { createWebTestRuntime } from '#web/shared/lib/providers/web-runtime.fixture';
import { applyPress, pressNotification } from './press-notification';

const N1 = NotificationId.parse('n1');

const row = (id: string) =>
  Notification.parse({
    id,
    category: 'requests',
    event: 'x',
    title: 't',
    body: 'b',
    read: false,
    createdAt: 1,
  });

function inbox(): NotificationsView {
  return { notifications: [row('n1'), row('n2')], unread: 2, unseen: 2, canArchive: true };
}

function harness(press: (...args: unknown[]) => Promise<unknown>) {
  const runtime = createWebTestRuntime({ notifications: { press: vi.fn(press) } });
  const cache = new QueryClient();
  const key = runtime.queries.userQueries.notifications().queryKey;
  cache.setQueryData(key, inbox());
  const invalidate = vi.spyOn(cache, 'invalidateQueries');
  return { runtime, cache, key, invalidate };
}

describe('applyPress', () => {
  it('reads the pressed row and takes the counts the server answered', () => {
    const next = applyPress(inbox(), N1, { href: undefined, unread: 1, unseen: 0 });

    expect(next.notifications.map((n) => n.read)).toEqual([true, false]);
    expect(next.unread).toBe(1);
    expect(next.unseen).toBe(0);
  });
});

describe('pressNotification', () => {
  it('presses the row with this session and answers where a link goes', async () => {
    const { runtime, cache, key, invalidate } = harness(async () => ({
      href: '/movies/ab12',
      unread: 1,
      unseen: 1,
    }));

    const href = await pressNotification(runtime, cache, { id: N1, action: 'watch' });

    expect(runtime.client.notifications.press).toHaveBeenCalledWith(N1, 'watch');
    expect(href).toBe('/movies/ab12');
    expect(cache.getQueryData<NotificationsView>(key)?.unread).toBe(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: key });
  });

  it('passes a refusal on and still refreshes the inbox', async () => {
    const refused = new KromaApiError(403, 'refused', { error: 'Not yours.' });
    const { runtime, cache, key, invalidate } = harness(() => Promise.reject(refused));

    await expect(pressNotification(runtime, cache, { id: N1, action: 'approve' })).rejects.toBe(
      refused,
    );

    expect(cache.getQueryData<NotificationsView>(key)?.unread).toBe(2);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: key });
  });
});
