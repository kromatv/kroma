import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { drawer, openDrawer, serveInbox } from '#web/features/notifications/inbox-stage.fixture';
import { APPROVE, arrived } from '#web/features/notifications/notification.fixture';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { press } from '#web/shared/lib/providers/page-stage.fixture';

const row = (name: string | RegExp) => screen.findByRole('button', { name });

describe('one row', () => {
  it('opens what it is about, reads as read and closes the drawer', async () => {
    const server = serveInbox([arrived('a', { link: '/movies/ab12' })]);

    const router = await openDrawer();
    const opener = await screen.findByRole('link', { name: /^Title a/ });
    expect(opener.getAttribute('href')).toBe('/movies/ab12');
    await press(/^Title a/, 'link');

    await waitFor(() => expect(router.state.location.pathname).toBe('/movies/ab12'));
    expect(server.sent).toHaveBeenCalledWith('POST /api/notifications/read', { ids: ['a'] });
    await waitFor(() => expect(drawer()).toBeNull());
  });

  it('keeps the tab its address asks for', async () => {
    serveInbox([arrived('a', { link: '/admin/monitoring?tab=requests' })]);

    const router = await openDrawer();
    await screen.findByRole('link', { name: /^Title a/ });
    await press(/^Title a/, 'link');

    await waitFor(() => expect(router.state.location.pathname).toBe('/admin/monitoring'));
    expect(router.state.location.search).toEqual({ tab: 'requests' });
  });

  it('stays in the drawer when it leads nowhere', async () => {
    const server = serveInbox([arrived('a')]);

    const router = await openDrawer();
    await row(/^Title a/);
    await press(/^Title a/);

    expect(server.sent).toHaveBeenCalledWith('POST /api/notifications/read', { ids: ['a'] });
    expect(router.state.location.pathname).toBe('/start');
    expect(drawer()).not.toBeNull();
  });

  it('goes back to unread from its toggle', async () => {
    const server = serveInbox([arrived('a', { read: true })]);

    await openDrawer();
    await row(/^Title a/);
    await press('Mark as unread · Title a');

    expect(server.sent).toHaveBeenCalledWith('POST /api/notifications/unread', { ids: ['a'] });
  });

  it('answers a press before the server does', async () => {
    const server = serveInbox([arrived('a')]);
    server.held.add('POST /api/notifications/read');
    await openDrawer();
    await row(/^Title a/);

    await press('Mark as read · Title a');

    expect(await row('Mark as unread · Title a')).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Unread' })).toBeTruthy();
  });

  it('is put back at once when the server refuses the mark', async () => {
    const server = serveInbox([arrived('a', { read: true })]);
    server.refused.add('POST /api/notifications/unread');
    await openDrawer();
    await row(/^Title a/);
    server.held.add('GET /api/notifications');

    await press('Mark as unread · Title a');

    await waitFor(() =>
      expect(server.sent).toHaveBeenLastCalledWith('GET /api/notifications', undefined),
    );
    expect(screen.getByRole('button', { name: 'Mark as unread · Title a' })).toBeTruthy();
  });

  it('says how often it repeated, and over how long', async () => {
    const now = Date.now();
    serveInbox([arrived('a', { count: 3, createdAt: now - 7_200_000, updatedAt: now })]);

    await openDrawer();

    expect(await row(/^Title a · Body a · .+ · 3 times · From .+ to .+ · Unread$/)).toBeTruthy();
  });

  it('gives no span to repeats that came at once', async () => {
    serveInbox([arrived('a', { count: 2 })]);

    await openDrawer();

    expect(await row(/^Title a · Body a · .+ · 2 times · Unread$/)).toBeTruthy();
  });

  it.each([
    ['Settled by Ana', { resolvedBy: { id: 'u2', name: 'Ana' } }],
    ['Settled', {}],
  ])('says "%s" once nobody has to act', async (text, by) => {
    serveInbox([arrived('a', { resolved: true, ...by })]);

    await openDrawer();

    expect(await screen.findByText(text)).toBeTruthy();
  });

  it('presses its button on the server without opening the row', async () => {
    const server = serveInbox([arrived('a', { link: '/requests', actions: [APPROVE] })]);

    const router = await openDrawer();
    await row('Approve');
    await press('Approve');

    await waitFor(() =>
      expect(server.sent).toHaveBeenCalledWith(
        'POST /api/notifications/a/actions/approve',
        undefined,
      ),
    );
    expect(router.state.location.pathname).toBe('/start');
  });

  it('follows a link button, tells the server and closes the drawer', async () => {
    const film = { id: 'film', label: 'See the film', kind: 'link', href: '/movies/ab12' };
    const server = serveInbox([arrived('a', { link: '/admin/reports', actions: [film] })]);

    const router = await openDrawer();
    await screen.findByRole('link', { name: 'See the film' });
    await press('See the film', 'link');

    await waitFor(() => expect(router.state.location.pathname).toBe('/movies/ab12'));
    expect(server.sent).toHaveBeenCalledWith('POST /api/notifications/a/actions/film', undefined);
    await waitFor(() => expect(drawer()).toBeNull());
  });

  it.each([
    { what: 'the film it announces', href: '/movies/ab12', upNext: null, opened: '/watch/ab12' },
    {
      what: 'the episode the reader is at',
      href: '/shows/s1',
      upNext: { item: mediaItem({ id: 'e4' }), resume: true },
      opened: '/watch/e4',
    },
    {
      what: 'nothing of a show with no episode left, but opens it',
      href: '/shows/s1',
      upNext: null,
      opened: '/shows/s1',
    },
  ])('plays $what', async ({ href, upNext, opened }) => {
    const watch = { id: 'watch', label: 'Watch', kind: 'link', href, verb: 'watch' };
    const server = serveInbox([arrived('a', { link: href, actions: [watch] })]);
    server.answers.set('GET /api/shows/s1/up-next', upNext);

    const router = await openDrawer();
    await press('Watch · Title a');

    await waitFor(() => expect(router.state.location.pathname).toBe(opened));
    expect(server.sent).toHaveBeenCalledWith('POST /api/notifications/read', { ids: ['a'] });
    await waitFor(() => expect(drawer()).toBeNull());
  });
});
