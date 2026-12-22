import { NotificationId, NotificationsView } from '@kromatv/client/notifications';
import { describe, expect, it } from 'vitest';
import { arrived } from '#web/features/notifications/notification.fixture';
import { applyRead, NO_STICKY, unreadView } from '#web/features/notifications/read-state';

const A = NotificationId.parse('a');
const unread = (id: string) => arrived(id);
const read = (id: string) => arrived(id, { read: true });

const inbox = (rows: ReturnType<typeof arrived>[], count: number) =>
  NotificationsView.parse({ notifications: rows, unread: count });

describe('moving one row between read and unread', () => {
  it('marks the row alone, and takes one off the badge', () => {
    const after = applyRead(inbox([unread('a'), unread('b')], 2), { id: A, read: true });

    expect(after.notifications.map((one) => one.read)).toEqual([true, false]);
    expect(after.unread).toBe(1);
  });

  it('puts a row back and takes the badge up with it', () => {
    const after = applyRead(inbox([read('a'), read('b')], 0), { id: A, read: false });

    expect(after.notifications.map((one) => one.read)).toEqual([false, true]);
    expect(after.unread).toBe(1);
  });

  it('never counts below nothing', () => {
    expect(applyRead(inbox([unread('a')], 0), { id: A, read: true }).unread).toBe(0);
  });

  it('hands back the very same view when nothing moved', () => {
    const settled = inbox([read('a')], 0);
    const elsewhere = inbox([unread('b')], 1);

    expect(applyRead(settled, { id: A, read: true })).toBe(settled);
    expect(applyRead(elsewhere, { id: A, read: true })).toBe(elsewhere);
  });
});

const idsOf = ({ rows }: ReturnType<typeof unreadView>) => rows.map((one) => one.id);

describe('what the unread filter shows', () => {
  it('keeps only the rows still unread', () => {
    const view = unreadView([unread('a'), read('b'), unread('c')], NO_STICKY);

    expect(idsOf(view)).toEqual(['a', 'c']);
  });

  it('holds on to a row the reader has just marked read', () => {
    const { sticky } = unreadView([unread('a'), unread('b')], NO_STICKY);

    const view = unreadView([read('a'), unread('b')], sticky);

    expect(idsOf(view)).toEqual(['a', 'b']);
  });

  it('forgets a row the server has dropped rather than remembering it forever', () => {
    const { sticky } = unreadView([unread('a')], NO_STICKY);

    const view = unreadView([unread('b')], sticky);

    expect([...view.sticky]).toEqual(['b']);
  });
});
