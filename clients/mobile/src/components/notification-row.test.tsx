// @vitest-environment jsdom

import { Notification } from '@kromatv/client/notifications';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Alert, type AlertButton } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const server = vi.hoisted(() => ({
  markRead: vi.fn(async () => undefined),
  markUnread: vi.fn(async () => undefined),
  archive: vi.fn(async () => undefined),
  unarchive: vi.fn(async () => undefined),
  delete: vi.fn(async () => undefined),
}));
const phone = vi.hoisted(() => ({ follow: vi.fn(), refresh: vi.fn() }));

vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string, params?: object) =>
    params ? `${key} ${Object.values(params).join(' ')}` : key,
}));
vi.mock('#mobile/lib/modules/router-stand-in', () => ({ usePathFollower: () => phone.follow }));
vi.mock('#mobile/lib/notifications', () => ({
  notificationPath: ({ href }: { href?: string | null }) => href ?? null,
  useRefreshNotifications: () => phone.refresh,
}));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    notifications: server,
    media: { artwork: { resolve: (url?: string | null) => url ?? null } },
  }),
}));
vi.mock('#mobile/components/fade-image.component', () => ({
  FadeImage: ({ uri }: { uri: string }) => <img alt="poster" src={uri} />,
}));
vi.mock('#mobile/components/notification-row-buttons.component', () => ({
  NotificationRowButtons: () => null,
}));

const { NotificationRow } = await import('./notification-row.component');

const NOW = Date.parse('2026-12-23T12:00:00Z');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const ROW = Notification.parse({
  id: 'n1',
  category: 'media',
  event: 'media.added',
  title: 'Heat is here',
  body: 'Watch it tonight',
  read: false,
  createdAt: NOW,
});

let menu: AlertButton[] = [];

beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
  vi.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons = []) => {
    menu = buttons;
  });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

type Shelf = Partial<{ canArchive: boolean; archived: boolean }>;

function showRow(fields: object = {}, shelf: Shelf = {}) {
  const onError = vi.fn();
  render(
    <NotificationRow
      row={{ ...ROW, ...fields }}
      canArchive
      archived={false}
      onError={onError}
      {...shelf}
    />,
  );
  return onError;
}

const openRow = () => fireEvent.click(screen.getByRole('button', { name: /Heat is here/ }));

const openMenu = () =>
  fireEvent.click(screen.getByRole('button', { name: 'notifications.actions' }));

function choose(text: string) {
  menu.find((entry) => entry.text === text)?.onPress?.();
}

describe('what a notification says', () => {
  it.each([
    ['time.justNow', 20_000],
    ['time.minutesAgo 1', MINUTE],
    ['time.minutesAgo 59', 59 * MINUTE],
    ['time.hoursAgo 1', HOUR],
    ['time.hoursAgo 23', 23 * HOUR],
    ['time.daysAgo 1', 24 * HOUR],
    ['time.justNow', -HOUR],
  ])('dates it %s', (said, age) => {
    showRow({ createdAt: NOW - age });

    expect(screen.getByText(said)).toBeTruthy();
  });

  it('counts the ones it stands for', () => {
    showRow({ count: 3 });

    expect(screen.getByText('notifications.repeatCount 3')).toBeTruthy();
  });

  it.each([
    ['notifications.resolved', { resolved: true }],
    ['notifications.resolvedBy Ana', { resolved: true, resolvedBy: { id: 'u1', name: 'Ana' } }],
  ])('says %s once settled', (said, fields) => {
    showRow(fields);

    expect(screen.getByText(said)).toBeTruthy();
  });

  it('shows its poster when it has one, and a glyph for what happened otherwise', () => {
    showRow({ imageUrl: '/poster.jpg' });
    const posters = screen.queryAllByRole('img', { name: 'poster' }).length;
    cleanup();
    showRow();

    expect(posters).toBe(1);
    expect(screen.queryByRole('img', { name: 'poster' })).toBeNull();
    expect(document.querySelector('.tabler-icon-player-play-filled')).not.toBeNull();
  });

  it('shows a bell for an event this phone does not know', () => {
    showRow({ event: 'from.the.future' });

    expect(document.querySelector('.tabler-icon-bell')).not.toBeNull();
  });
});

describe('a press on a notification', () => {
  it('marks it read and opens what it is about', async () => {
    showRow({ href: '/item/heat' });

    openRow();

    expect(phone.follow).toHaveBeenCalledExactlyOnceWith('/item/heat');
    expect(server.markRead).toHaveBeenCalledExactlyOnceWith(['n1']);
    await waitFor(() => expect(phone.refresh).toHaveBeenCalledOnce());
  });

  it('changes nothing on one already read that leads nowhere', () => {
    showRow({ read: true });

    openRow();

    expect(phone.follow).not.toHaveBeenCalled();
    expect(server.markRead).not.toHaveBeenCalled();
  });

  it('says the server did not answer', async () => {
    server.markRead.mockRejectedValueOnce(new Error('offline'));
    const onError = showRow();

    openRow();

    await waitFor(() => expect(onError).toHaveBeenLastCalledWith('error.serverBody'));
    expect(onError.mock.calls[0]).toEqual([null]);
    expect(phone.refresh).toHaveBeenCalledOnce();
  });
});

describe('the menu of a notification', () => {
  it.each([
    { read: false, entry: 'notifications.markRead', call: 'markRead' },
    { read: true, entry: 'notifications.markUnread', call: 'markUnread' },
  ] as const)('$entry changes one whose reading is $read', async ({ read, entry, call }) => {
    showRow({ read });

    openMenu();
    choose(entry);

    expect(server[call]).toHaveBeenCalledExactlyOnceWith(['n1']);
    await waitFor(() => expect(phone.refresh).toHaveBeenCalledOnce());
  });

  it.each([
    { shelf: {}, entry: 'notifications.archive', call: 'archive', asked: ['n1'] },
    {
      shelf: { archived: true },
      entry: 'notifications.unarchive',
      call: 'unarchive',
      asked: ['n1'],
    },
    { shelf: { canArchive: false }, entry: 'common.delete', call: 'delete', asked: 'n1' },
  ] as const)('$entry puts one away from $shelf', async ({ shelf, entry, call, asked }) => {
    showRow({}, shelf);

    openMenu();
    choose(entry);

    expect(server[call]).toHaveBeenCalledExactlyOnceWith(asked);
    expect(menu.map(({ text }) => text)).toEqual([
      'notifications.markRead',
      entry,
      'common.cancel',
    ]);
    await waitFor(() => expect(phone.refresh).toHaveBeenCalledOnce());
  });
});
