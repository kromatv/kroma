// @vitest-environment jsdom

import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  drawer,
  openDrawer,
  serveInbox,
  showBell,
} from '#web/features/notifications/inbox-stage.fixture';
import { APPROVE, arrived } from '#web/features/notifications/notification.fixture';
import { press } from '#web/shared/lib/providers/page-stage.fixture';

const DAY = 86_400_000;

const isOff = (name: string) =>
  screen.getByRole('button', { name }).getAttribute('aria-disabled') === 'true';
const row = (name: string | RegExp) => screen.findByRole('button', { name });
const filterBy = (name: RegExp) => press(name, 'radio');

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('the bell', () => {
  it('says how many arrived since the drawer was last open', async () => {
    serveInbox([arrived('a'), arrived('b')]);

    await showBell();

    expect((await row('Notifications, 2 new')).textContent).toBe('2');
  });

  it('stops counting at nine', async () => {
    serveInbox(Array.from({ length: 10 }, (_, at) => arrived(`n${at}`)));

    await showBell();

    expect((await row('Notifications, 10 new')).textContent).toBe('9+');
  });

  it('wears no badge when nothing is new', async () => {
    serveInbox([arrived('a', { read: true })]);

    await showBell();

    expect((await row('Notifications')).textContent).toBe('');
  });

  it('clears its badge as the drawer opens', async () => {
    const server = serveInbox([arrived('a')]);
    server.held.add('POST /api/notifications/seen');

    await showBell();
    await row('Notifications, 1 new');
    await press('Notifications, 1 new');

    expect(await row('Notifications')).toBeTruthy();
    expect(server.sent).toHaveBeenCalledWith('POST /api/notifications/seen', {});
  });
});

describe('the drawer', () => {
  it('puts what waits for an answer first', async () => {
    serveInbox([arrived('a'), arrived('b', { actions: [APPROVE] })]);

    await openDrawer();

    await row(/^Title b/);
    const headings = screen.getAllByRole('heading', { level: 3 });
    expect(headings.map((one) => one.textContent)).toEqual(['Waiting for your answer', 'Today']);
  });

  it('files the rows under the day they last arrived', async () => {
    serveInbox([
      arrived('a'),
      arrived('b', { createdAt: Date.now() - DAY }),
      arrived('c', { createdAt: Date.now() - 9 * DAY }),
    ]);

    await openDrawer();

    await row(/^Title a/);
    const headings = screen.getAllByRole('heading', { level: 3 });
    expect(headings.map((one) => one.textContent)).toEqual(['Today', 'Yesterday', 'Earlier']);
  });

  it('shows the shape of the list while it loads', async () => {
    const server = serveInbox([]);
    server.held.add('GET /api/notifications');

    await openDrawer();

    expect(screen.queryByText('Nothing new')).toBeNull();
    expect(screen.queryByRole('heading', { level: 3 })).toBeNull();
  });

  it('says there is nothing new in an empty inbox', async () => {
    serveInbox([]);

    await openDrawer();

    expect(await screen.findByText('Nothing new')).toBeTruthy();
  });

  it('closes from its own button', async () => {
    serveInbox([]);

    await openDrawer();
    await press('Close');

    await waitFor(() => expect(drawer()).toBeNull());
  });
});

describe('what the drawer is showing', () => {
  it('keeps the unread rows alone, and counts them on the filter', async () => {
    serveInbox([arrived('a'), arrived('b', { read: true })]);

    await openDrawer();
    await row(/^Title b/);
    await filterBy(/^Unread, 1/);

    expect(await row(/^Title a/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Title b/ })).toBeNull();
  });

  it('keeps a row marked read in place until the filter changes', async () => {
    const server = serveInbox([arrived('a'), arrived('b')]);

    await openDrawer();
    await filterBy(/^Unread/);
    server.inbox = [arrived('a', { read: true }), arrived('b')];
    await press('Mark as read · Title a');

    expect(await row('Mark as unread · Title a')).toBeTruthy();

    await filterBy(/^All/);
    await filterBy(/^Unread/);
    expect(screen.queryByRole('button', { name: /^Title a/ })).toBeNull();
    expect(await row(/^Title b/)).toBeTruthy();
  });

  it('says the reader is caught up when every row was read', async () => {
    serveInbox([arrived('a', { read: true })]);

    await openDrawer();
    await filterBy(/^Unread/);

    expect(await screen.findByText("You're all caught up")).toBeTruthy();
  });

  it('says nothing is new rather than caught up in an empty inbox', async () => {
    serveInbox([]);

    await openDrawer();
    await filterBy(/^Unread/);

    expect(await screen.findByText('Nothing new')).toBeTruthy();
  });

  it('says nothing is archived yet', async () => {
    serveInbox([arrived('a')]);

    await openDrawer();
    await filterBy(/^Archived/);

    expect(await screen.findByText('Nothing archived')).toBeTruthy();
  });

  it('brings an archived row back to the inbox', async () => {
    const server = serveInbox([], [arrived('old', { read: true, actions: [APPROVE] })]);

    await openDrawer();
    await filterBy(/^Archived/);
    await row(/^Title old/);
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull();
    server.archived = [];
    await press('Move back to inbox · Title old');

    expect(await screen.findByText('Nothing archived')).toBeTruthy();
    expect(server.sent).toHaveBeenCalledWith('POST /api/notifications/unarchive', {
      ids: ['old'],
    });
  });
});

describe('acting on the whole inbox', () => {
  it('marks every row read', async () => {
    const server = serveInbox([arrived('a')]);

    await openDrawer();
    await row(/^Title a/);
    server.inbox = [arrived('a', { read: true })];
    await press('Mark all as read');

    await waitFor(() => expect(isOff('Mark all as read')).toBe(true));
    expect(server.sent).toHaveBeenCalledWith('POST /api/notifications/read', {});
    expect(await row('Mark as unread · Title a')).toBeTruthy();
  });

  it('puts every read row away', async () => {
    const server = serveInbox([arrived('a', { read: true })]);

    await openDrawer();
    await row(/^Title a/);
    server.inbox = [];
    await press('Archive read notifications');

    expect(await screen.findByText('Nothing new')).toBeTruthy();
    expect(server.sent).toHaveBeenCalledWith('POST /api/notifications/archive/read', {});
  });

  it('offers neither when it would change nothing', async () => {
    serveInbox([]);

    await openDrawer();
    await screen.findByText('Nothing new');

    expect(isOff('Mark all as read')).toBe(true);
    expect(isOff('Archive read notifications')).toBe(true);
  });

  it.each([
    ['Mark all as read', 'POST /api/notifications/read'],
    ['Archive read notifications', 'POST /api/notifications/archive/read'],
  ])('holds "%s" while the server works', async (name, route) => {
    const server = serveInbox([arrived('a'), arrived('b', { read: true })]);
    server.held.add(route);

    await openDrawer();
    await row(/^Title a/);
    await press(name);

    expect(isOff(name)).toBe(true);
    expect(within(screen.getByRole('button', { name })).getByRole('progressbar')).toBeTruthy();
  });
});
