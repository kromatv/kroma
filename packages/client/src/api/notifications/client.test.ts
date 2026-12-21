import { describe, expect, it } from 'vitest';
import { checkEndpoint, type Endpoint } from '../../endpoints.fixture';
import { recordingClient } from '../../kroma-client.fixture';
import { NotificationId } from './ids';

const notification = NotificationId.parse('n 1');
const PREFS = { categories: [{ category: 'requests' as const, inApp: true, push: false }] };
const TYPE_CHOICE = { types: [{ type: 'system.job.failed', inApp: false, push: false }] };

describe('the notification-centre endpoints', () => {
  it.each<Endpoint>([
    { name: 'list', call: (c) => c.notifications.list(), method: 'GET', path: '/notifications' },
    {
      name: 'list, of the rows put away',
      call: (c) => c.notifications.list({ archived: true }),
      method: 'GET',
      path: '/notifications?archived=true',
    },
    {
      name: 'markSeen',
      call: (c) => c.notifications.markSeen(),
      method: 'POST',
      path: '/notifications/seen',
      body: {},
    },
    {
      name: 'archive',
      call: (c) => c.notifications.archive([notification]),
      method: 'POST',
      path: '/notifications/archive',
      body: { ids: ['n 1'] },
    },
    {
      name: 'archiveRead, which names no row at all',
      call: (c) => c.notifications.archiveRead(),
      method: 'POST',
      path: '/notifications/archive/read',
      body: {},
    },
    {
      name: 'unarchive',
      call: (c) => c.notifications.unarchive([notification]),
      method: 'POST',
      path: '/notifications/unarchive',
      body: { ids: ['n 1'] },
    },
    {
      name: 'interacted',
      call: (c) => c.notifications.interacted(notification),
      method: 'POST',
      path: '/notifications/n%201/interacted',
    },
    {
      name: 'press',
      call: (c) => c.notifications.press(notification, 'join'),
      method: 'POST',
      path: '/notifications/n%201/actions/join',
    },
    {
      name: 'markRead',
      call: (c) => c.notifications.markRead([notification]),
      method: 'POST',
      path: '/notifications/read',
      body: { ids: ['n 1'] },
    },
    {
      name: 'markUnread',
      call: (c) => c.notifications.markUnread([notification]),
      method: 'POST',
      path: '/notifications/unread',
      body: { ids: ['n 1'] },
    },
    {
      name: 'markAllRead, which names no row at all',
      call: (c) => c.notifications.markAllRead(),
      method: 'POST',
      path: '/notifications/read',
      body: {},
    },
    {
      name: 'delete',
      call: (c) => c.notifications.delete(notification),
      method: 'DELETE',
      path: '/notifications/n%201',
    },
    {
      name: 'prefs',
      call: (c) => c.notifications.prefs(),
      method: 'GET',
      path: '/notifications/prefs',
    },
    {
      name: 'deliveries',
      call: (c) => c.notifications.deliveries(),
      method: 'GET',
      path: '/notifications/deliveries',
    },
    {
      name: 'setPrefs',
      call: (c) => c.notifications.setPrefs(PREFS),
      method: 'PUT',
      path: '/notifications/prefs',
      body: PREFS,
    },
    {
      name: 'setPrefs, with one kind and no category',
      call: (c) => c.notifications.setPrefs(TYPE_CHOICE),
      method: 'PUT',
      path: '/notifications/prefs',
      body: TYPE_CHOICE,
    },
  ])('$name', checkEndpoint);
});

describe('running a notification action', () => {
  it.each<Endpoint>([
    {
      name: 'strips the /api the transport adds back',
      call: (c) => c.notifications.runAction({ href: '/api/requests/r1/approve' }),
      method: 'POST',
      path: '/requests/r1/approve',
    },
    {
      name: 'sends the verb the action names, whatever its case',
      call: (c) => c.notifications.runAction({ href: '/api/requests/r1', method: 'delete' }),
      method: 'DELETE',
      path: '/requests/r1',
    },
    {
      name: 'puts',
      call: (c) => c.notifications.runAction({ href: '/api/requests/r1', method: 'PUT' }),
      method: 'PUT',
      path: '/requests/r1',
    },
    {
      name: 'patches',
      call: (c) => c.notifications.runAction({ href: '/api/requests/r1', method: 'PATCH' }),
      method: 'PATCH',
      path: '/requests/r1',
    },
  ])('$name', checkEndpoint);
});

describe('the push endpoints', () => {
  it.each<Endpoint>([
    { name: 'key', call: (c) => c.notifications.push.key(), method: 'GET', path: '/push/key' },
    {
      name: 'subscribe',
      call: (c) =>
        c.notifications.push.subscribe({ transport: 'webpush', endpoint: 'https://push/x' }),
      method: 'POST',
      path: '/push/subscribe',
      body: { transport: 'webpush', endpoint: 'https://push/x' },
    },
    {
      name: 'seal',
      call: (c) => c.notifications.push.seal({ endpoint: 'v1.GRANT', sealOffer: 'offer' }),
      method: 'POST',
      path: '/push/seal',
      body: { endpoint: 'v1.GRANT', sealOffer: 'offer' },
    },
    {
      name: 'unsubscribe',
      call: (c) => c.notifications.push.unsubscribe('https://push/x'),
      method: 'DELETE',
      path: '/push/subscribe',
      body: { endpoint: 'https://push/x' },
    },
    { name: 'test', call: (c) => c.notifications.push.test(), method: 'POST', path: '/push/test' },
  ])('$name', checkEndpoint);
});

const registering = (json: unknown, status = 200) =>
  recordingClient(() => ({ status, json })).client.notifications.push.subscribe({
    transport: 'relay',
    endpoint: 'v1.GRANT',
  });

describe('what a registration answers', () => {
  it("is the server's half of the key it was offered", async () => {
    await expect(registering({ sealAnswer: 'answer' })).resolves.toEqual({ sealAnswer: 'answer' });
  });

  it('is nothing from a server that agreed on none', async () => {
    await expect(registering(undefined, 204)).resolves.toEqual({});
  });
});
