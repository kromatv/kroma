import { BEARER, recordingClient } from '@kromatv/client/test';
import { describe, expect, it } from 'vitest';
import { handleTap, pushData } from './taps';

type Notification = Parameters<typeof pushData>[0];

function notification(data: unknown): Notification {
  return { request: { content: { data } } } as unknown as Notification;
}

function response(data: Record<string, unknown>, actionIdentifier: string) {
  return {
    notification: notification(data),
    actionIdentifier,
  } as unknown as Parameters<typeof handleTap>[0];
}

const APPROVE = { id: 'approve', method: 'POST', href: '/api/requests/r1/approve' };

describe('pushData', () => {
  it('reads the fields off an iOS payload', () => {
    const d = pushData(
      notification({
        id: 'n1',
        link: '/movie/ab12',
        category: 'media_available',
        actions: [APPROVE],
      }),
    );
    expect(d.id).toBe('n1');
    expect(d.link).toBe('/movie/ab12');
    expect(d.category).toBe('media_available');
    expect(d.actions).toEqual([APPROVE]);
  });

  it('reads actions that arrived as an encoded string (Android)', () => {
    // An FCM `data` value is a string.
    const d = pushData(notification({ id: 'n1', actions: JSON.stringify([APPROVE]) }));
    expect(d.actions).toEqual([APPROVE]);
  });

  it('survives a payload with nothing useful in it', () => {
    expect(pushData(notification({})).actions).toEqual([]);
    expect(pushData(notification({ actions: 'not json' })).actions).toEqual([]);
    expect(pushData(notification({ actions: [{ id: 'x' }] })).actions).toEqual([]);
    expect(pushData(notification({ link: 42 })).link).toBeUndefined();
  });

  it('defaults a missing method rather than dropping the action', () => {
    const d = pushData(notification({ actions: [{ id: 'a', href: '/api/x' }] }));
    expect(d.actions[0]).toEqual({ id: 'a', href: '/api/x', method: 'POST' });
  });

  it('reads the subject off both wrappings', () => {
    const subject = { kind: 'movie', id: 'ab12' };

    expect(pushData(notification({ subject })).subject).toEqual(subject);
    expect(pushData(notification({ subject: JSON.stringify(subject) })).subject).toEqual(subject);
    expect(pushData(notification({ subject: 'not json' })).subject).toBeUndefined();
  });

  it.each([undefined, 'nonsense'])('still opens the app on a payload of %s', (data) => {
    expect(pushData(notification(data))).toEqual({ actions: [] });
  });
});

const REVIEW = {
  id: 'approve',
  label: 'Approve',
  kind: 'api',
  method: 'POST',
  href: '/api/requests/r1/approve',
};

const PAUSE_ALL = { ...APPROVE, href: '/api/module/tv.kroma.torrents/downloads/pause-all' };

function row(actions: unknown[], link = '/movies/ab12') {
  return {
    id: 'n1',
    category: 'requests',
    event: 'request.submitted',
    title: 'New request',
    body: 'Dune',
    link,
    actions,
    read: false,
    createdAt: 0,
  };
}

const BEFORE_PRESSES = { ok: false, status: 404, json: { error: 'not found' } };

function serverListing(
  rows: unknown[],
  failing: { path?: string } = {},
  presses: Record<string, unknown> = BEFORE_PRESSES,
) {
  return recordingClient(
    (url, init) => {
      if (failing.path && url.endsWith(failing.path)) {
        return { ok: false, status: 500, json: { error: 'boom' } };
      }
      if (url.includes('/actions/')) {
        return presses;
      }
      return (init?.method ?? 'GET') === 'GET' ? { json: { notifications: rows, unread: 1 } } : {};
    },
    { authToken: BEARER },
  );
}

function current(answer: Record<string, unknown>) {
  return serverListing([row([REVIEW])], {}, answer);
}

function screen(href: string) {
  return { kind: 'screen', href };
}

function sent(calls: { method: string; path: string }[]): string[] {
  return calls
    .filter((c) => c.method !== 'GET' && !c.path.includes('/actions/'))
    .map((c) => `${c.method} ${c.path}`);
}

const ITEM = { id: 'n1', link: '/movie/ab12', actions: [APPROVE] };
const RAN = ['POST /requests/r1/approve', 'POST /notifications/n1/interacted'];
const BODY = 'expo.modules.notifications.actions.DEFAULT';
const PRESSED = { json: { href: null, unread: 0, unseen: 0 } };

async function tapped(
  { client, calls }: ReturnType<typeof serverListing>,
  push: Record<string, unknown>,
  button = 'default',
) {
  const route = await handleTap(response(push, button), client);
  return { route, sent: sent(calls), all: calls.map((c) => `${c.method} ${c.path}`) };
}

describe('handleTap', () => {
  it.each([
    ['the action the server lists', ITEM],
    ['what the signed-in server lists, never the href', { id: 'n1', actions: [PAUSE_ALL] }],
  ])('runs %s for the tapped button, and does not navigate', async (_, push) => {
    const tap = await tapped(serverListing([row([REVIEW])]), push, 'approve');

    expect(tap).toMatchObject({ sent: RAN, route: null });
  });

  it.each([
    ['the server lists no such button', serverListing([row([])]), 'approve'],
    ['the signed-in server has no such notification', serverListing([]), 'approve'],
    ['the server cannot be asked', serverListing([], { path: '/notifications' }), 'approve'],
    ['the payload does not describe the button', serverListing([row([REVIEW])]), 'deny'],
    ['the server refused the press', current({ ok: false, status: 409, json: {} }), 'approve'],
  ])('opens the app and sends nothing when %s', async (_, server, button) => {
    const tap = await tapped(server, ITEM, button);

    expect(tap).toMatchObject({ sent: [], route: screen('/item/ab12') });
  });

  it('asks nothing of the server for a push that names no notification', async () => {
    const tap = await tapped(serverListing([row([REVIEW])]), { ...ITEM, id: undefined }, 'approve');

    expect(tap).toMatchObject({ all: [], route: screen('/item/ab12') });
  });

  it('still settles the tap when the server cannot record the press', async () => {
    const server = serverListing([row([REVIEW])], { path: '/interacted' });

    const { route } = await tapped(server, ITEM, 'approve');

    expect(route).toBeNull();
  });

  it.each([
    ['the press', '/actions/approve'],
    ['the route of an older server', '/r1/approve'],
  ])('falls back to opening the app when %s fails', async (_what, path) => {
    const { route } = await tapped(serverListing([row([REVIEW])], { path }), ITEM, 'approve');

    expect(route).toEqual(screen('/item/ab12'));
  });

  it('navigates on a body tap, translating the web link', async () => {
    const server = serverListing([row([REVIEW], '/watch/ef56')]);

    const tap = await tapped(server, { ...ITEM, link: '/watch/ef56' }, BODY);

    expect(tap).toMatchObject({ sent: [], route: screen('/player/ef56') });
  });

  it.each([
    ['a push about a request on the console', { link: '/admin/requests/r1' }, '/admin/requests/r1'],
    ['a push about the reports on the console', { link: '/admin/reports' }, '/admin/reports'],
    [
      'what the push is about rather than where it says it points',
      { subject: { kind: 'show', id: 'shw' }, link: '/requests' },
      '/show/shw',
    ],
  ])('opens %s', async (_, push, href) => {
    const { route } = await tapped(serverListing([]), push);

    expect(route).toEqual(screen(href));
  });

  it('opens what the listed notification opens rather than what the push carries', async () => {
    const approved = {
      ...row([], '/requests'),
      event: 'request.approved',
      subject: { kind: 'request', id: 'r1' },
      data: { requestId: 'r1', kind: 'movie', tmdbId: 438631, status: 'approved' },
    };
    const { route } = await tapped(serverListing([approved]), { id: 'n1', link: '/requests' });

    expect(route).toEqual(screen('/discover/movie/438631'));
  });

  it("opens the server's web page for a page the phone does not draw", async () => {
    const { client } = serverListing([]);

    const route = await handleTap(response({ link: '/whats-new' }, 'default'), client);

    expect(route).toEqual({ kind: 'web', url: `${client.baseUrl}/whats-new` });
  });

  it('does not navigate when the push points nowhere', async () => {
    const { route } = await tapped(serverListing([]), {});

    expect(route).toBeNull();
  });

  it.each([
    { name: 'a button that only links', kind: 'link', method: 'POST', href: REVIEW.href },
    {
      name: 'an admin route that deletes',
      kind: 'api',
      method: 'DELETE',
      href: '/api/admin/users/u2',
    },
    {
      name: 'a POST to an admin route',
      kind: 'api',
      method: 'POST',
      href: '/api/admin/server/restart',
    },
    { name: 'a review button that deletes', kind: 'api', method: 'DELETE', href: REVIEW.href },
    {
      name: 'a review id that climbs',
      kind: 'api',
      method: 'POST',
      href: '/api/requests/../approve',
    },
    {
      name: 'a module route that climbs out',
      kind: 'api',
      method: 'POST',
      href: '/api/module/tv.kroma.vpn/../../admin/users',
    },
    {
      name: 'a module route with a query',
      kind: 'api',
      method: 'POST',
      href: '/api/module/tv.kroma.vpn/connect?then=x',
    },
  ])('opens the app and sends nothing for $name', async ({ kind, method, href }) => {
    const server = serverListing([row([{ ...REVIEW, kind, method, href }])]);

    const tap = await tapped(server, ITEM, 'approve');

    expect(tap).toMatchObject({ sent: [], route: screen('/item/ab12') });
  });

  it('sends the approve button as one POST with the session', async () => {
    const { client, calls } = serverListing([row([REVIEW])]);

    await handleTap(response({ id: 'n1', actions: [APPROVE] }, 'approve'), client);

    expect(calls[1]?.headers.get('authorization')).toBe(`Bearer ${BEARER}`);
  });

  it('sends a POST to a route under a module', async () => {
    const href = '/api/module/tv.kroma.torrents/jobs/7/retry';
    const retry = { ...REVIEW, id: 'retry', method: undefined, href };
    const push = { id: 'n1', actions: [{ ...retry, label: undefined }] };

    const tap = await tapped(serverListing([row([retry])]), push, 'retry');

    expect(tap.sent).toEqual([
      'POST /module/tv.kroma.torrents/jobs/7/retry',
      'POST /notifications/n1/interacted',
    ]);
  });
});

describe('handleTap on a server that presses buttons', () => {
  it.each([
    ['the tapped button', [APPROVE], 'approve'],
    ['a button the banner names by its verb', [], 'later'],
  ])('presses %s and stays in the background once it ran', async (_, actions, button) => {
    const tap = await tapped(current(PRESSED), { id: 'n1', actions }, button);

    expect(tap).toMatchObject({ all: [`POST /notifications/n1/actions/${button}`], route: null });
  });

  it.each([
    ['where a link button answered', '/movies/ab12', '/item/ab12'],
    ['the room a Join button invites to', '/together/r1', '/together/r1'],
  ])('opens %s', async (_, href, opened) => {
    const server = current({ json: { href, unread: 0, unseen: 0 } });

    const { route } = await tapped(server, { id: 'n1', actions: [] }, 'join');

    expect(route).toEqual(screen(opened));
  });

  it('opens a body tap without pressing anything', async () => {
    const tap = await tapped(current(PRESSED), { id: 'n1', actions: [APPROVE] }, BODY);

    expect(tap.all).toEqual(['GET /notifications']);
  });
});
