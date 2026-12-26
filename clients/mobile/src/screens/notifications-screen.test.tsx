import type { Notification } from '@kromatv/client/notifications';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openScreen, resetSignedInPhone, signedInPhone } from './signed-in-phone.fixture';

const page = vi.hoisted(() => ({ focused: true }));

vi.mock('expo-router', async () => ({
  ...(await import('./signed-in-phone.fixture')).routerStub,
  useIsFocused: () => page.focused,
}));
vi.mock('#mobile/lib/i18n', async () => (await import('./signed-in-phone.fixture')).i18nStub);
vi.mock('#mobile/lib/session', () => ({ useClient: () => signedInPhone.client }));
vi.mock('#mobile/components/kromie/page-kromie.component', () => ({
  PageKromie: ({ scene }: { scene: string }) => <p>{`a kromie, ${scene}`}</p>,
}));
vi.mock('#mobile/components/notification-row.component', () => ({
  NotificationRow: ({
    row,
    archived,
    canArchive,
    onError,
  }: {
    row: Notification;
    archived: boolean;
    canArchive: boolean;
    onError: (message: string) => void;
  }) => (
    <button type="button" onClick={() => onError(`${row.title} was refused`)}>
      {[row.title, archived && 'archived', canArchive && 'can be archived']
        .filter(Boolean)
        .join(', ')}
    </button>
  ),
}));

const { default: Notifications } = await import('../app/(app)/notifications');

const DAY_MS = 86_400_000;

const row = (title: string, over: Record<string, unknown> = {}) => ({
  id: title,
  category: 'media',
  event: 'media.added',
  title,
  body: '',
  read: true,
  createdAt: Date.now(),
  ...over,
});

const inbox = (notifications: unknown[], counts: { unread: number; unseen?: number }) => ({
  notifications,
  ...counts,
});

const after = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const reads = () => signedInPhone.asked.filter((path) => path === '/notifications');

const markAll = () => screen.queryByRole('button', { name: 'notifications.markAllRead' });

const COUNTS = { unread: 0, unseen: 0 };

beforeEach(() => {
  resetSignedInPhone();
  page.focused = true;
});

describe('the inbox', () => {
  it('lists its rows under the day each came', async () => {
    signedInPhone.answers['/notifications'] = inbox(
      [row('Heat'), row('Dune', { createdAt: Date.now() - 5 * DAY_MS })],
      COUNTS,
    );

    openScreen(<Notifications />);

    expect(await screen.findByText(/^Heat/)).toBeTruthy();
    expect(screen.getByText('notifications.groupToday')).toBeTruthy();
    expect(screen.getByText('notifications.groupEarlier')).toBeTruthy();
    expect(screen.getByText('Dune, can be archived')).toBeTruthy();
  });

  it('says it is empty, beside a Kromie', async () => {
    signedInPhone.answers['/notifications'] = inbox([], COUNTS);

    openScreen(<Notifications />);

    expect(await screen.findByText('notifications.empty')).toBeTruthy();
    expect(screen.getByText('notifications.emptyHint')).toBeTruthy();
    expect(screen.getByText('a kromie, asleep')).toBeTruthy();
  });

  it('asks again when the server failed and the viewer retries', async () => {
    openScreen(<Notifications />);
    const retry = await screen.findByText('error.retry');
    signedInPhone.answers['/notifications'] = inbox([row('Heat')], COUNTS);

    fireEvent.click(retry);

    expect(await screen.findByText(/^Heat/)).toBeTruthy();
  });

  it('says it is not on the phone yet, not that it failed, with the server out of reach', async () => {
    const cut = Promise.reject(new TypeError('Network request failed'));
    cut.catch(() => undefined);
    signedInPhone.answers['/notifications'] = cut;

    openScreen(<Notifications />);

    expect(await screen.findByText('offline.unkeptTitle')).toBeTruthy();
    expect(screen.queryByText('error.serverTitle')).toBeNull();
  });

  it('says what the server refused of a row', async () => {
    signedInPhone.answers['/notifications'] = inbox([row('Heat')], COUNTS);
    openScreen(<Notifications />);

    fireEvent.click(await screen.findByText(/^Heat/));

    expect(await screen.findByText('Heat was refused')).toBeTruthy();
  });
});

describe('the rows an inbox shows', () => {
  it('keeps the unread ones, and counts them on their filter', async () => {
    signedInPhone.answers['/notifications'] = inbox([row('Heat', { read: false }), row('Dune')], {
      unread: 1,
      unseen: 0,
    });
    openScreen(<Notifications />);

    fireEvent.click(await screen.findByText('notifications.filterUnreadCount 1'));

    expect(screen.getByText(/^Heat/)).toBeTruthy();
    expect(screen.queryByText(/^Dune/)).toBeNull();
  });

  it('says that nothing is unread, which is no occasion for a Kromie', async () => {
    signedInPhone.answers['/notifications'] = inbox([row('Dune')], COUNTS);
    openScreen(<Notifications />);
    await screen.findByText(/^Dune/);

    fireEvent.click(screen.getByText('notifications.filterUnread'));

    expect(screen.getByText('notifications.emptyUnread')).toBeTruthy();
    expect(screen.queryByText(/a kromie/)).toBeNull();
  });

  it('goes back to every row', async () => {
    signedInPhone.answers['/notifications'] = inbox([row('Dune')], COUNTS);
    openScreen(<Notifications />);
    await screen.findByText(/^Dune/);
    fireEvent.click(screen.getByText('notifications.filterUnread'));

    fireEvent.click(screen.getByText('notifications.filterAll'));

    expect(screen.getByText(/^Dune/)).toBeTruthy();
  });

  it('reads the archive only once it is asked for', async () => {
    signedInPhone.answers['/notifications'] = inbox([row('Dune')], COUNTS);
    signedInPhone.answers['/notifications?archived=true'] = inbox([row('Heat')], COUNTS);
    openScreen(<Notifications />);
    const archived = await screen.findByText('notifications.filterArchived');
    const askedBefore = [...signedInPhone.asked];

    fireEvent.click(archived);

    expect(await screen.findByText('Heat, archived, can be archived')).toBeTruthy();
    expect(askedBefore).not.toContain('/notifications?archived=true');
  });

  it('says that the archive is empty', async () => {
    signedInPhone.answers['/notifications'] = inbox([row('Dune')], COUNTS);
    signedInPhone.answers['/notifications?archived=true'] = inbox([], COUNTS);
    openScreen(<Notifications />);

    fireEvent.click(await screen.findByText('notifications.filterArchived'));

    expect(await screen.findByText('notifications.emptyArchived')).toBeTruthy();
  });

  it('offers no archive on a server that keeps none', async () => {
    signedInPhone.answers['/notifications'] = inbox([row('Dune')], { unread: 0 });

    openScreen(<Notifications />);

    expect(await screen.findByText('Dune')).toBeTruthy();
    expect(screen.queryByText('notifications.filterArchived')).toBeNull();
  });
});

describe('reading the inbox', () => {
  it('counts every row as seen while the page is in front', async () => {
    signedInPhone.answers['/notifications'] = inbox([row('Dune')], { unread: 0, unseen: 2 });

    openScreen(<Notifications />);

    await waitFor(() => expect(signedInPhone.asked).toContain('/notifications/seen'));
  });

  it.each([
    [1, true],
    [0, false],
  ])('with %i rows not seen yet, tells the server so: %s', async (unseen, told) => {
    signedInPhone.answers['/notifications'] = inbox([row('Dune')], { unread: 0, unseen });
    const markSeen = vi.spyOn(signedInPhone.client.notifications, 'markSeen');

    openScreen(<Notifications />);
    await screen.findByText(/^Dune/);

    expect(markSeen.mock.calls.length > 0).toBe(told);
  });

  it('counts none as seen from behind another page', async () => {
    page.focused = false;
    signedInPhone.answers['/notifications'] = inbox([row('Dune')], { unread: 0, unseen: 2 });

    openScreen(<Notifications />);
    await screen.findByText(/^Dune/);

    expect(signedInPhone.asked).not.toContain('/notifications/seen');
  });

  it('tells a server that refuses to hear it only once', async () => {
    signedInPhone.answers['/notifications'] = inbox([row('Dune')], { unread: 2, unseen: 2 });
    Object.defineProperty(signedInPhone.answers, '/notifications/seen', {
      get: () => after(15),
      configurable: true,
      enumerable: true,
    });

    openScreen(<Notifications />);
    await waitFor(() => expect(reads()).toHaveLength(2));
    await act(() => after(30));

    expect(signedInPhone.asked).toEqual([
      '/notifications',
      '/notifications/seen',
      '/notifications',
    ]);
  });

  it('marks every row read, then asks for the inbox again', async () => {
    signedInPhone.answers['/notifications'] = inbox([row('Dune')], { unread: 1, unseen: 0 });
    signedInPhone.answers['/notifications/read'] = COUNTS;
    openScreen(<Notifications />);
    await screen.findByText(/^Dune/);
    signedInPhone.answers['/notifications'] = inbox([row('Dune')], COUNTS);

    fireEvent.click(await screen.findByRole('button', { name: 'notifications.markAllRead' }));

    await waitFor(() => expect(markAll()).toBeNull());
    expect(signedInPhone.asked).toContain('/notifications/read');
    expect(screen.queryByText('error.serverBody')).toBeNull();
  });

  it('says when the server refused to mark them, and lets the viewer try again', async () => {
    signedInPhone.answers['/notifications'] = inbox([row('Dune')], { unread: 1, unseen: 0 });
    openScreen(<Notifications />);

    fireEvent.click(await screen.findByRole('button', { name: 'notifications.markAllRead' }));

    expect(await screen.findByText('error.serverBody')).toBeTruthy();
    await waitFor(() => expect(markAll()?.getAttribute('aria-disabled')).not.toBe('true'));
  });

  it('offers nothing to mark while everything is read', async () => {
    signedInPhone.answers['/notifications'] = inbox([row('Dune')], COUNTS);

    openScreen(<Notifications />);

    expect(await screen.findByText(/^Dune/)).toBeTruthy();
    expect(markAll()).toBeNull();
  });
});
