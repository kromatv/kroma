import { describe, expect, it } from 'vitest';
import {
  DeliveriesView,
  InboxCounts,
  Notification,
  NotificationDelivery,
  NotificationPrefs,
  NotificationsView,
  PressAnswer,
} from './schemas';

const SENT = {
  id: 'd1',
  notificationId: 'n1',
  deviceId: 'sub-1',
  device: 'Firefox on Mac',
  transport: 'webpush',
  status: 'sent',
  createdAt: 1_800_000_000_000,
};

describe('a delivery record', () => {
  it('reads a reader’s own attempt, which names no account', () => {
    const parsed = NotificationDelivery.parse(SENT);

    expect(parsed.account).toBeUndefined();
    expect(parsed.status).toBe('sent');
  });

  it('reads the admin view, where every attempt names whose device it was', () => {
    const parsed = NotificationDelivery.parse({
      ...SENT,
      status: 'gone',
      account: { id: 'u1', username: 'Ana' },
    });

    expect(parsed.account?.username).toBe('Ana');
  });

  it('keeps an attempt that reached no device at all', () => {
    const parsed = NotificationDelivery.parse({
      id: 'd2',
      transport: 'relay',
      status: 'failed',
      error: 'push service returned 400',
      createdAt: 1,
    });

    expect(parsed.device).toBeUndefined();
    expect(parsed.error).toBe('push service returned 400');
  });

  it('refuses an outcome this build does not know', () => {
    expect(() => NotificationDelivery.parse({ ...SENT, status: 'queued' })).toThrow();
  });

  it('reads an empty view rather than treating it as absent', () => {
    expect(DeliveriesView.parse({ deliveries: [] }).deliveries).toEqual([]);
  });
});

const CATEGORIES = [{ category: 'system', inApp: true, push: true }];

describe('the delivery matrix', () => {
  it('reads every kind with its category, its label and its switches', () => {
    const parsed = NotificationPrefs.parse({
      categories: CATEGORIES,
      types: [
        {
          type: 'tv.kroma.torrents/download.completed',
          category: 'downloads',
          label: 'Téléchargements terminés',
          inApp: true,
          push: false,
        },
      ],
    });

    expect(parsed.types[0]?.label).toBe('Téléchargements terminés');
    expect(parsed.types[0]?.push).toBe(false);
  });

  it('reads a server built before per-type choice as one with no kinds', () => {
    const parsed = NotificationPrefs.parse({ categories: CATEGORIES });

    expect(parsed.types).toEqual([]);
  });
});

describe('the inbox counts', () => {
  it('reads the unseen count a current server sends, and that it keeps an archive', () => {
    const view = NotificationsView.parse({ notifications: [], unread: 3, unseen: 1 });

    expect(InboxCounts.parse({ unread: 3, unseen: 1 })).toEqual({ unread: 3, unseen: 1 });
    expect(view.canArchive).toBe(true);
  });

  it('lets the unread count stand in for unseen from a server that predates it', () => {
    const view = NotificationsView.parse({ notifications: [], unread: 4 });

    expect(view.unseen).toBe(4);
    expect(view.canArchive).toBe(false);
    expect(InboxCounts.parse({ unread: 2 })).toEqual({ unread: 2, unseen: 2 });
  });
});

const INVITE = {
  id: 'n9',
  category: 'media',
  event: 'custom',
  title: 'Ana is watching Dune',
  body: 'Join her',
  read: false,
  createdAt: 1_800_000_000_000,
  actions: [
    { id: 'join', label: 'Join', kind: 'link', href: '/together/r1', verb: 'join' },
    { id: 'later', label: 'Not now', kind: 'api', href: '/api/x', verb: 'later' },
  ],
};

describe('a row with buttons', () => {
  it('keeps each button’s verb, the expiry and how loudly it may break in', () => {
    const row = Notification.parse({
      ...INVITE,
      expiresAt: 1_800_000_600_000,
      interruption: 'time_sensitive',
    });

    expect(row.actions.map((a) => a.verb)).toEqual(['join', 'later']);
    expect(row.expiresAt).toBe(1_800_000_600_000);
    expect(row.interruption).toBe('time_sensitive');
  });

  it('drops a level it does not know, which then reads as a plain banner', () => {
    const unknown = Notification.parse({ ...INVITE, interruption: 'critical' });

    expect(unknown.interruption).toBeUndefined();
  });
});

describe('a press', () => {
  it('answers where a link goes and nothing for a call the server ran', () => {
    const link = PressAnswer.parse({ href: '/together/r1', unread: 0, unseen: 0 });
    const call = PressAnswer.parse({ href: null, unread: 2, unseen: 1 });

    expect(link.href).toBe('/together/r1');
    expect(call).toEqual({ href: undefined, unread: 2, unseen: 1 });
  });
});
