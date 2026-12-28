import { KromaApiError } from '@kromatv/client';
import { Notification } from '@kromatv/client/notifications';
import { I18nProvider } from '@kromatv/ui';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode, Ref } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { longPress } from '#mobile/lib/long-press.fixture';

const server = vi.hoisted(() => ({
  markRead: vi.fn(async () => undefined),
  markUnread: vi.fn(async () => undefined),
  archive: vi.fn(async () => undefined),
  unarchive: vi.fn(async () => undefined),
  delete: vi.fn(async () => undefined),
  press: vi.fn(async (): Promise<{ href: string | null }> => ({ href: null })),
}));
const phone = vi.hoisted(() => ({
  follow: vi.fn(),
  refresh: vi.fn(),
  play: vi.fn(async () => undefined),
  playShow: vi.fn(async () => true),
  swipedBack: vi.fn(),
}));

interface SwipeableProps {
  ref: Ref<{ close(): void }>;
  renderRightActions: (swiped: { value: number }) => ReactNode;
  children: ReactNode;
}

vi.mock('react-native-gesture-handler/ReanimatedSwipeable', async () => {
  const { useImperativeHandle } = await import('react');
  function Swipeable({ ref, renderRightActions, children }: SwipeableProps) {
    useImperativeHandle(ref, () => ({ close: phone.swipedBack }));
    return (
      <>
        {children}
        <section aria-label="swiped">{renderRightActions({ value: 1 })}</section>
      </>
    );
  }
  return { default: Swipeable };
});
vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string, params?: object) =>
    params ? `${key} ${Object.values(params).join(' ')}` : key,
}));
vi.mock('#mobile/lib/modules/router-stand-in', () => ({ usePathFollower: () => phone.follow }));
vi.mock('#mobile/lib/notifications', () => ({
  notificationPath: ({ link }: { link?: string }) => link,
  useRefreshNotifications: () => phone.refresh,
}));
vi.mock('#mobile/lib/play.hook', () => ({ usePlay: () => ({ play: phone.play }) }));
vi.mock('#mobile/lib/play-show.hook', () => ({ usePlayShow: () => phone.playShow }));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({
    notifications: server,
    media: { artwork: { resolve: (url?: string | null) => url ?? null } },
  }),
}));

const { NotificationRow } = await import('./notification-row.component');

const NOW = Date.parse('2026-12-23T12:00:00Z');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const ROW = Notification.parse({
  id: 'n1',
  category: 'media',
  event: 'media.added',
  title: 'New in the library',
  body: 'Heat',
  read: false,
  createdAt: NOW,
});

beforeEach(() => {
  vi.spyOn(Date, 'now').mockReturnValue(NOW);
});

type Shelf = Partial<{ canArchive: boolean; archived: boolean }>;

function showRow(fields: object = {}, shelf: Shelf = {}) {
  const onError = vi.fn();
  render(
    <I18nProvider locale="en">
      <NotificationRow
        row={Notification.parse({ ...ROW, ...fields })}
        canArchive
        archived={false}
        onError={onError}
        {...shelf}
      />
    </I18nProvider>,
  );
  return onError;
}

const openRow = () => fireEvent.click(screen.getByRole('button', { name: /^Heat/ }));

const swiped = () => within(screen.getByRole('region', { name: 'swiped' }));

const inkOf = (entry: string) =>
  getComputedStyle(within(screen.getByRole('menuitem', { name: entry })).getByText(entry)).color;

const watch = (href: string) => ({
  actions: [{ id: 'watch', label: 'Watch', kind: 'link', href, verb: 'watch' }],
});

const pressWatch = () =>
  act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Watch · Heat' }));
  });

describe('when a notification came', () => {
  it.each([
    ['time.justNow', 20_000],
    ['time.minutesAgo 1', MINUTE],
    ['time.minutesAgo 59', 59 * MINUTE],
    ['time.hoursAgo 1', HOUR],
    ['time.hoursAgo 23', 23 * HOUR],
    ['time.daysAgo 1', 24 * HOUR],
    ['time.justNow', -HOUR],
  ])('is said as %s', (said, age) => {
    showRow({ createdAt: NOW - age });

    expect(screen.getByText(`New in the library · ${said}`)).toBeTruthy();
  });
});

describe('a press on a notification', () => {
  it('marks it read and opens what it is about', async () => {
    showRow({ link: '/item/heat' });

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

describe('its play button', () => {
  it('plays the film it announces, and reads it', async () => {
    showRow(watch('/movies/m1'));

    await pressWatch();

    expect(phone.play).toHaveBeenCalledExactlyOnceWith('m1');
    expect(server.markRead).toHaveBeenCalledExactlyOnceWith(['n1']);
    expect(phone.follow).not.toHaveBeenCalled();
  });

  it.each([
    ['plays the episode a viewer of the show is at', true, []],
    ['opens a show that has nothing left to play', false, [['/shows/s1']]],
  ])('%s', async (_what, left, opened) => {
    phone.playShow.mockResolvedValueOnce(left);
    showRow(watch('/shows/s1'));

    await pressWatch();

    expect(phone.playShow).toHaveBeenCalledExactlyOnceWith('s1');
    expect(phone.follow.mock.calls).toEqual(opened);
  });
});

describe('an answer', () => {
  const invited = {
    event: 'together.invited',
    title: 'Ana invites you',
    actions: [
      { id: 'join', label: 'Join', kind: 'link', href: '/together/r1' },
      { id: 'later', label: 'Not now', kind: 'api', href: '/api/together/rooms/r1/decline' },
    ],
  };

  it.each([
    { name: 'Join', action: 'join', href: '/together/r1', opened: [['/together/r1']] },
    { name: 'Not now', action: 'later', href: null, opened: [] },
  ])('$name is pressed on the server', async ({ name, action, href, opened }) => {
    server.press.mockResolvedValueOnce({ href });
    showRow(invited);

    fireEvent.click(screen.getByRole('button', { name }));

    await waitFor(() => expect(phone.refresh).toHaveBeenCalledOnce());
    expect(server.press).toHaveBeenCalledExactlyOnceWith('n1', action);
    expect(phone.follow.mock.calls).toEqual(opened);
  });

  it('says why the server refused', async () => {
    server.press.mockRejectedValueOnce(
      new KromaApiError(409, 'refused', { error: 'The room ended.' }),
    );
    const onError = showRow(invited);

    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));

    await waitFor(() => expect(onError).toHaveBeenLastCalledWith('The room ended.'));
  });
});

describe('what else can be done with it', () => {
  it.each([
    { read: false, entry: 'notifications.markRead', call: 'markRead' },
    { read: true, entry: 'notifications.markUnread', call: 'markUnread' },
  ] as const)('$entry changes one whose reading is $read', async ({ read, entry, call }) => {
    showRow({ read });

    fireEvent.click(swiped().getByRole('button', { name: entry }));

    expect(phone.swipedBack).toHaveBeenCalledOnce();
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

    fireEvent.click(swiped().getByRole('button', { name: entry }));

    expect(server[call]).toHaveBeenCalledExactlyOnceWith(asked);
    await waitFor(() => expect(phone.refresh).toHaveBeenCalledOnce());
  });

  it('is reachable without a swipe, from the menu of a long press', async () => {
    showRow({ link: '/item/heat' });

    longPress(screen.getByRole('button', { name: /^Heat/ }));
    const entries = screen.getAllByRole('menuitem').map((entry) => entry.textContent);
    fireEvent.click(screen.getByRole('menuitem', { name: 'notifications.archive' }));

    expect(entries).toEqual(['notifications.markRead', 'notifications.archive']);
    expect(server.archive).toHaveBeenCalledExactlyOnceWith(['n1']);
    expect(phone.follow).not.toHaveBeenCalled();
    await waitFor(() => expect(phone.refresh).toHaveBeenCalledOnce());
  });

  it.each([
    [
      'what explains the news',
      { event: 'system.test', title: 'Heat', body: 'All good' },
      'All good',
    ],
    ['what kind of news it is', {}, 'New in the library'],
  ])('comes with %s in the menu', (_what, fields, said) => {
    showRow(fields);

    longPress(screen.getByRole('button', { name: /^Heat/ }));

    const menu = within(screen.getByRole('menu', { name: 'Heat' }));
    expect([menu.getByText('Heat'), menu.getByText(said)]).toHaveLength(2);
  });

  it('says the news alone where there is nothing more to it', () => {
    showRow({ title: 'Heat', body: '' });

    longPress(screen.getByRole('button', { name: /^Heat/ }));

    const menu = within(screen.getByRole('menu', { name: 'Heat' }));
    expect(menu.getByText('Heat').parentElement?.childElementCount).toBe(1);
  });

  it('stands out in the menu when it cannot be taken back', () => {
    showRow({}, { canArchive: false });

    longPress(screen.getByRole('button', { name: /^Heat/ }));

    expect(inkOf('common.delete')).toBe('var(--kroma-danger)');
    expect(inkOf('notifications.markRead')).toBe('var(--kroma-text-80)');
  });
});
