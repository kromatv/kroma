import { KromaApiError } from '@kromatv/client';
import { ServerEvent } from '@kromatv/client/events';
import { Notification, type PressAnswer } from '@kromatv/client/notifications';
import { describe, expect, it, vi } from 'vitest';
import { createEventTap } from '#tv/shared/events/event-tap';
import { createUrgentNotices, isUrgent } from './urgent-notices';

const NOW = 1_000_000;

function row(over: Record<string, unknown> = {}): Notification {
  return Notification.parse({
    id: 'n1',
    category: 'media',
    event: 'together.invited',
    title: 'Ana invites you to watch Dune',
    body: 'They are 42 minutes in.',
    read: false,
    createdAt: NOW,
    interruption: 'time_sensitive',
    actions: [
      { id: 'join', label: 'Join', kind: 'link', href: '/movies/ab12', style: 'primary' },
      { id: 'later', label: 'Not now', kind: 'api', href: '/api/together/rooms/r1/decline' },
    ],
    ...over,
  });
}

function stage(inbox: () => Promise<readonly Notification[]>) {
  const tap = createEventTap();
  const notices = createUrgentNotices(() => NOW);
  const press = vi.fn(async (): Promise<PressAnswer> => ({
    href: undefined,
    unread: 0,
    unseen: 0,
  }));
  const open = vi.fn();
  const detach = notices.attach({ tap, inbox: vi.fn(inbox), press, open });
  tap.opened();
  const hear = async (frame: Record<string, unknown>) => {
    tap.heard(ServerEvent.parse(frame));
    await new Promise((settle) => setTimeout(settle, 0));
  };
  return { notices, press, open, detach, hear };
}

const created = (id = 'n1') => ({ type: 'notification.created', id, unread: 1 });
const updated = (id = 'n1') => ({ type: 'notification.updated', id });

describe('a row that interrupts a television', () => {
  it('is urgent, open, has a button and has not expired', () => {
    expect(isUrgent(row(), NOW)).toBe(true);
    expect(isUrgent(row({ expiresAt: NOW + 1 }), NOW)).toBe(true);
  });

  it.each([
    ['sent quietly', { interruption: 'active' }],
    ['settled', { resolved: true }],
    ['without buttons', { actions: [] }],
    ['expired', { expiresAt: NOW }],
  ])('is not one when %s', (_, over) => {
    expect(isUrgent(row(over), NOW)).toBe(false);
  });
});

describe('the notice on screen', () => {
  it('shows an urgent row as it arrives, and tells the screen', async () => {
    const { notices, hear } = stage(async () => [row()]);
    const listener = vi.fn();
    notices.subscribe(listener);

    await hear(created());

    expect(notices.current()?.id).toBe('n1');
    expect(listener).toHaveBeenCalled();
  });

  it('leaves a row that is not urgent in the inbox', async () => {
    const { notices, hear } = stage(async () => [row({ interruption: 'active' })]);

    await hear(created());

    expect(notices.current()).toBeNull();
  });

  it('shows nothing when the inbox cannot be read or lacks the row', async () => {
    const failing = stage(() => Promise.reject(new Error('offline')));
    const missing = stage(async () => [row({ id: 'n2' })]);

    await failing.hear(created());
    await missing.hear(created());

    expect(failing.notices.current()).toBeNull();
    expect(missing.notices.current()).toBeNull();
  });

  it('leaves once the row on screen was settled elsewhere', async () => {
    let rows = [row()];
    const { notices, hear } = stage(async () => rows);
    await hear(created());

    rows = [row({ resolved: true, actions: [] })];
    await hear(updated('n9'));
    await hear({ type: 'library.updated' });
    const stillShown = notices.current()?.id;
    await hear(updated());

    expect(stillShown).toBe('n1');
    expect(notices.current()).toBeNull();
  });

  it('stays away when it was put away while it was read again', async () => {
    const { notices, hear } = stage(async () => [row()]);
    await hear(created());

    const again = hear(updated());
    notices.dismiss();
    await again;

    expect(notices.current()).toBeNull();
  });

  it('leaves when its expiry passes', async () => {
    vi.useFakeTimers();
    const { notices, hear } = stage(async () => [row({ expiresAt: NOW + 5000 })]);
    const arrival = hear(created());
    await vi.advanceTimersByTimeAsync(0);
    await arrival;

    vi.advanceTimersByTime(4999);
    const before = notices.current()?.id;
    vi.advanceTimersByTime(1);

    expect(before).toBe('n1');
    expect(notices.current()).toBeNull();
  });

  it('stays for an expiry further off than a timer can wait', async () => {
    vi.useFakeTimers();
    const { notices, hear } = stage(async () => [row({ expiresAt: NOW + 40 * 86_400_000 })]);
    const arrival = hear(created());
    await vi.advanceTimersByTimeAsync(0);
    await arrival;

    vi.advanceTimersByTime(86_400_000);

    expect(notices.current()?.id).toBe('n1');
  });

  it('is put away unanswered', async () => {
    const { notices, press, hear } = stage(async () => [row()]);
    await hear(created());

    notices.dismiss();

    expect(notices.current()).toBeNull();
    expect(press).not.toHaveBeenCalled();
  });

  it('presses a button on the server, leaves, and opens the title a link answers', async () => {
    const { notices, press, open, hear } = stage(async () => [row()]);
    press.mockResolvedValueOnce({ href: '/movies/ab12', unread: 0, unseen: 0 });
    await hear(created());

    await notices.press('join');

    expect(press).toHaveBeenCalledWith('n1', 'join');
    expect(open).toHaveBeenCalledWith({ type: 'movie', id: 'ab12' });
    expect(notices.current()).toBeNull();
  });

  it('opens the room a Join answers', async () => {
    const { notices, press, open, hear } = stage(async () => [row()]);
    press.mockResolvedValueOnce({ href: '/together/r1', unread: 0, unseen: 0 });
    await hear(created());

    await notices.press('join');

    expect(open).toHaveBeenCalledWith({ type: 'room', id: 'r1' });
  });

  it.each(['/admin/requests', undefined])('opens nothing for %s', async (href) => {
    const { notices, press, open, hear } = stage(async () => [row()]);
    press.mockResolvedValueOnce({ href, unread: 0, unseen: 0 });
    await hear(created());

    await notices.press('join');

    expect(open).not.toHaveBeenCalled();
  });

  it('leaves and passes the refusal on when the server refuses the press', async () => {
    const { notices, press, hear } = stage(async () => [row()]);
    press.mockRejectedValueOnce(new KromaApiError(409, 'gone', { error: 'The room ended.' }));
    await hear(created());

    await expect(notices.press('later')).rejects.toThrow();
    expect(notices.current()).toBeNull();
  });

  it('presses nothing when nothing is on screen', async () => {
    const { notices, press } = stage(async () => [row()]);

    await notices.press('join');

    expect(press).not.toHaveBeenCalled();
  });

  it('stops listening and puts the notice away once the server is left', async () => {
    const { notices, detach, hear } = stage(async () => [row()]);
    await hear(created());

    detach();
    await hear(created());

    expect(notices.current()).toBeNull();
  });
});
