// Tapping a push. The payload parsing is the part worth pinning: the two
// services wrap our fields differently, and getting it wrong turns every action
// button into a dead tap that looks like a server problem.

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
    // Every FCM `data` value must be a string, so the list travels encoded.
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

  it('reads a notification that carries no payload at all', () => {
    const d = pushData(notification(undefined));
    expect(d.actions).toEqual([]);
    expect(d.link).toBeUndefined();
  });

  it('still opens the app on a payload that is not an object', () => {
    const d = pushData(notification('nonsense'));
    expect(d.actions).toEqual([]);
    expect(d.link).toBeUndefined();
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

function all(calls: { method: string; path: string }[]): string[] {
  return calls.map((c) => `${c.method} ${c.path}`);
}

describe('handleTap', () => {
  it('runs the action the server lists for the tapped button and does not navigate', async () => {
    const { client, calls } = serverListing([row([REVIEW])]);

    const route = await handleTap(
      response({ id: 'n1', link: '/admin/requests', actions: [APPROVE] }, 'approve'),
      client,
    );

    expect(sent(calls)).toEqual(['POST /requests/r1/approve', 'POST /notifications/n1/interacted']);
    expect(route).toBeNull();
  });

  it('runs what the signed-in server lists, never the href the push carries', async () => {
    const { client, calls } = serverListing([row([REVIEW])]);

    await handleTap(response({ id: 'n1', actions: [PAUSE_ALL] }, 'approve'), client);

    expect(sent(calls)).toEqual(['POST /requests/r1/approve', 'POST /notifications/n1/interacted']);
  });

  it('opens the app and sends nothing when the server lists no such button on that notification', async () => {
    const { client, calls } = serverListing([row([])]);

    const route = await handleTap(
      response({ id: 'n1', link: '/movie/ab12', actions: [PAUSE_ALL] }, 'approve'),
      client,
    );

    expect(sent(calls)).toEqual([]);
    expect(route).toEqual(screen('/item/ab12'));
  });

  it('opens the app and sends nothing when the signed-in server has no such notification', async () => {
    const { client, calls } = serverListing([]);

    const route = await handleTap(
      response({ id: 'n1', link: '/movie/ab12', actions: [APPROVE] }, 'approve'),
      client,
    );

    expect(sent(calls)).toEqual([]);
    expect(route).toEqual(screen('/item/ab12'));
  });

  it('asks nothing of the server for a push that names no notification', async () => {
    const { client, calls } = serverListing([row([REVIEW])]);

    const route = await handleTap(
      response({ link: '/movie/ab12', actions: [APPROVE] }, 'approve'),
      client,
    );

    expect(calls).toEqual([]);
    expect(route).toEqual(screen('/item/ab12'));
  });

  it('still settles the tap when the server cannot record the press', async () => {
    const { client } = serverListing([row([REVIEW])], { path: '/interacted' });

    const route = await handleTap(response({ id: 'n1', actions: [APPROVE] }, 'approve'), client);

    expect(route).toBeNull();
  });

  it('falls back to opening the app when the action fails', async () => {
    const { client } = serverListing([row([REVIEW])], { path: '/approve' });

    const route = await handleTap(
      response({ id: 'n1', link: '/movie/ab12', actions: [APPROVE] }, 'approve'),
      client,
    );

    expect(route).toEqual(screen('/item/ab12'));
  });

  it('falls back to opening the app when the server cannot be asked', async () => {
    const { client, calls } = serverListing([], { path: '/notifications' });

    const route = await handleTap(
      response({ id: 'n1', link: '/movie/ab12', actions: [APPROVE] }, 'approve'),
      client,
    );

    expect(sent(calls)).toEqual([]);
    expect(route).toEqual(screen('/item/ab12'));
  });

  it('navigates on a body tap, translating the web link', async () => {
    const { client, calls } = serverListing([row([REVIEW], '/watch/ef56')]);

    const route = await handleTap(
      response(
        { id: 'n1', link: '/watch/ef56', actions: [APPROVE] },
        'expo.modules.notifications.actions.DEFAULT',
      ),
      client,
    );

    expect(sent(calls)).toEqual([]);
    expect(route).toEqual(screen('/player/ef56'));
  });

  it('opens a push about the console on its console screen', async () => {
    const { client } = serverListing([]);

    const queue = await handleTap(response({ link: '/admin/requests/r1' }, 'default'), client);
    const reports = await handleTap(response({ link: '/admin/reports' }, 'default'), client);

    expect(queue).toEqual(screen('/admin/requests/r1'));
    expect(reports).toEqual(screen('/admin/reports'));
  });

  it('opens what the listed notification opens rather than what the push carries', async () => {
    const approved = {
      ...row([], '/requests'),
      event: 'request.approved',
      subject: { kind: 'request', id: 'r1' },
      data: { requestId: 'r1', kind: 'movie', tmdbId: 438631, status: 'approved' },
    };
    const { client } = serverListing([approved]);

    const route = await handleTap(response({ id: 'n1', link: '/requests' }, 'default'), client);

    expect(route).toEqual(screen('/discover/movie/438631'));
  });

  it("opens the server's web page for a page the phone does not draw", async () => {
    const { client } = serverListing([]);

    const route = await handleTap(response({ link: '/whats-new' }, 'default'), client);

    expect(route).toEqual({ kind: 'web', url: `${client.baseUrl}/whats-new` });
  });

  it('does not navigate when the push points nowhere', async () => {
    const { client } = serverListing([]);

    const route = await handleTap(response({}, 'default'), client);

    expect(route).toBeNull();
  });

  it('opens what the push is about rather than where it says it points', async () => {
    const { client } = serverListing([]);

    const route = await handleTap(
      response({ subject: { kind: 'show', id: 'shw' }, link: '/requests' }, 'default'),
      client,
    );

    expect(route).toEqual(screen('/show/shw'));
  });

  it('ignores an action id the payload does not describe', async () => {
    const { client, calls } = serverListing([row([REVIEW])]);

    const route = await handleTap(
      response({ id: 'n1', link: '/movie/ab12', actions: [APPROVE] }, 'deny'),
      client,
    );

    expect(sent(calls)).toEqual([]);
    expect(route).toEqual(screen('/item/ab12'));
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
    const { client, calls } = serverListing([row([{ ...REVIEW, kind, method, href }])]);

    const route = await handleTap(
      response({ id: 'n1', link: '/movie/ab12', actions: [APPROVE] }, 'approve'),
      client,
    );

    expect(sent(calls)).toEqual([]);
    expect(route).toEqual(screen('/item/ab12'));
  });

  it('sends the approve button as one POST with the session', async () => {
    const { client, calls } = serverListing([row([REVIEW])]);

    await handleTap(response({ id: 'n1', actions: [APPROVE] }, 'approve'), client);

    expect(calls[1]?.headers.get('authorization')).toBe(`Bearer ${BEARER}`);
  });

  it('sends a POST to a route under a module', async () => {
    const retry = { ...REVIEW, id: 'retry', href: '/api/module/tv.kroma.torrents/jobs/7/retry' };
    const { client, calls } = serverListing([row([retry])]);

    await handleTap(
      response({ id: 'n1', actions: [{ ...retry, label: undefined }] }, 'retry'),
      client,
    );

    expect(sent(calls)).toEqual([
      'POST /module/tv.kroma.torrents/jobs/7/retry',
      'POST /notifications/n1/interacted',
    ]);
  });
});

describe('handleTap on a server that presses buttons', () => {
  it('presses the tapped button and stays in the background once it ran', async () => {
    const { client, calls } = current({ json: { href: null, unread: 0, unseen: 0 } });

    const route = await handleTap(response({ id: 'n1', actions: [APPROVE] }, 'approve'), client);

    expect(all(calls)).toEqual(['POST /notifications/n1/actions/approve']);
    expect(route).toBeNull();
  });

  it('presses a button the banner names by its verb', async () => {
    const { client, calls } = current({ json: { href: null, unread: 0, unseen: 0 } });

    await handleTap(response({ id: 'n1', actions: [] }, 'later'), client);

    expect(all(calls)).toEqual(['POST /notifications/n1/actions/later']);
  });

  it('opens where a link button answered', async () => {
    const { client } = current({ json: { href: '/movies/ab12', unread: 0, unseen: 0 } });

    const route = await handleTap(response({ id: 'n1', actions: [] }, 'watch'), client);

    expect(route).toEqual(screen('/item/ab12'));
  });

  it('opens the room a Join button invites to', async () => {
    const { client } = current({ json: { href: '/together/r1', unread: 0, unseen: 0 } });

    const route = await handleTap(response({ id: 'n1', actions: [] }, 'join'), client);

    expect(route).toEqual(screen('/together/r1'));
  });

  it('opens the app, and runs nothing again, when the server refused the press', async () => {
    const { client, calls } = current({ ok: false, status: 409, json: { error: 'settled' } });

    const route = await handleTap(
      response({ id: 'n1', link: '/movie/ab12', actions: [APPROVE] }, 'approve'),
      client,
    );

    expect(sent(calls)).toEqual([]);
    expect(route).toEqual(screen('/item/ab12'));
  });

  it('opens a body tap without pressing anything', async () => {
    const { client, calls } = current({ json: { href: null, unread: 0, unseen: 0 } });

    await handleTap(
      response({ id: 'n1', actions: [APPROVE] }, 'expo.modules.notifications.actions.DEFAULT'),
      client,
    );

    expect(all(calls)).toEqual(['GET /notifications']);
  });
});
