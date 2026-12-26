import { describe, expect, it } from 'vitest';
import { apnsPayload, fcmMessage } from './notification';
import { Notification } from './schemas';

const notification = (over: Record<string, unknown> = {}) =>
  Notification.parse({ id: 'n1', title: 'Ready to watch', ...over });

const SHOW = { kind: 'show', id: '42' };

describe('apnsPayload', () => {
  it('carries the alert, a default sound and mutable-content', () => {
    const payload = apnsPayload(notification({ body: 'Dune is in your library.' }));
    expect(payload.aps).toEqual({
      alert: { title: 'Ready to watch', body: 'Dune is in your library.' },
      sound: 'default',
      'mutable-content': 1,
    });
    expect(payload.id).toBe('n1');
  });

  it('omits every optional field the caller did not send', () => {
    const payload = apnsPayload(notification());
    expect('link' in payload).toBe(false);
    expect('imageUrl' in payload).toBe(false);
    expect('actions' in payload).toBe(false);
    expect(payload.aps).not.toHaveProperty('category');
    expect(payload.aps).not.toHaveProperty('thread-id');
  });

  it('maps threadId onto Apple’s thread-id so episodes group in the shade', () => {
    const payload = apnsPayload(
      notification({ category: 'library', threadId: 'show-42', link: '/show/42', subject: SHOW }),
    );
    expect(payload.aps).toMatchObject({ category: 'library', 'thread-id': 'show-42' });
    expect(payload).toMatchObject({ link: '/show/42', subject: SHOW });
  });

  it('passes actions through as objects, not as a string', () => {
    const payload = apnsPayload(
      notification({
        imageUrl: 'https://img/1.jpg',
        actions: [{ id: 'play', href: '/api/play' }],
      }),
    );
    expect(payload.imageUrl).toBe('https://img/1.jpg');
    expect(payload.actions).toEqual([{ id: 'play', method: 'POST', href: '/api/play' }]);
  });
});

const SEALED = 'v1.V3VvUBxM5kA.AAECAwQFBgcICQoL';
const LONGEST = `v1.V3VvUBxM5kA.${'A'.repeat(3825)}`;

describe('a sealed notification', () => {
  it('reaches Apple as its sealed text, under a name and that something is new', () => {
    const payload = apnsPayload(notification({ title: undefined, sealed: SEALED }));

    expect(payload).toEqual({
      aps: {
        alert: { title: 'KROMA', 'loc-key': 'New notification' },
        sound: 'default',
        'mutable-content': 1,
      },
      id: 'n1',
      sealed: SEALED,
    });
  });

  it('reaches Google as data alone, so the app draws it and not the system', () => {
    const { message } = fcmMessage(notification({ title: undefined, sealed: SEALED }), 'DEVICE-A');

    expect(message).toEqual({
      token: 'DEVICE-A',
      data: { id: 'n1', sealed: SEALED },
      android: { priority: 'high' },
    });
  });

  it('forgets whatever the server also said in the clear', () => {
    expect(notification({ sealed: SEALED, body: 'Dune is in your library.' })).toEqual({
      id: 'n1',
      sealed: SEALED,
      urgency: 'high',
    });
  });

  it('fits in what Apple and Google take at its longest', () => {
    const longest = notification({ id: 'n'.repeat(128), title: undefined, sealed: LONGEST });

    const apple = JSON.stringify(apnsPayload(longest));

    expect(apple.length).toBeLessThanOrEqual(4096);
  });

  it.each([`${LONGEST}A`, 'Dune is in your library.', 'v2.V3VvUBxM5kA.AAEC'])(
    'is refused when it is no envelope: %.24s',
    (sealed) => {
      expect(() => notification({ title: undefined, sealed })).toThrow();
    },
  );
});

describe('fcmMessage', () => {
  it('addresses the device token and repeats the alert in `notification`', () => {
    const { message } = fcmMessage(notification({ body: 'b' }), 'DEVICE-A') as {
      message: Record<string, unknown>;
    };
    expect(message.token).toBe('DEVICE-A');
    expect(message.notification).toEqual({ title: 'Ready to watch', body: 'b' });
    expect(message.data).toEqual({ id: 'n1' });
  });

  it('encodes actions and the subject as strings, since every FCM data value must be one', () => {
    const { message } = fcmMessage(
      notification({
        actions: [{ id: 'play', href: '/api/play' }],
        link: '/show/42',
        subject: SHOW,
      }),
      'DEVICE-A',
    ) as { message: { data: Record<string, unknown> } };
    expect(typeof message.data.actions).toBe('string');
    expect(JSON.parse(String(message.data.actions))).toEqual([
      { id: 'play', method: 'POST', href: '/api/play' },
    ]);
    expect(message.data).toMatchObject({ link: '/show/42', subject: JSON.stringify(SHOW) });
  });

  it('sends a known category as the Android channel and as data', () => {
    const { message } = fcmMessage(
      notification({ category: 'media_available', imageUrl: 'https://img/1.jpg' }),
      'DEVICE-A',
    ) as {
      message: {
        data: Record<string, unknown>;
        notification: Record<string, unknown>;
        android: { notification: { channel_id: string } };
      };
    };
    expect(message.data.category).toBe('media_available');
    expect(message.android.notification.channel_id).toBe('media_available');
    expect(message.notification.image).toBe('https://img/1.jpg');
  });

  it('lands a category the app made no channel for on the default one', () => {
    expect(fcmMessage(notification({ category: 'kroma.watch' }), 'DEVICE-A')).toMatchObject({
      message: { android: { notification: { channel_id: 'default' } } },
    });
  });

  it('sends a notification with buttons as data only, for the app to draw with them', () => {
    const invite = notification({
      body: 'They are 42 minutes in.',
      category: 'kroma.join.later',
      imageUrl: 'https://img/1.jpg',
      urgency: 'low',
      actions: [{ id: 'later', href: '/api/together/rooms/r1/decline' }],
    });

    expect(fcmMessage(invite, 'DEVICE-A')).toEqual({
      message: {
        token: 'DEVICE-A',
        data: {
          id: 'n1',
          category: 'kroma.join.later',
          actions: JSON.stringify([
            { id: 'later', method: 'POST', href: '/api/together/rooms/r1/decline' },
          ]),
          title: 'Ready to watch',
          message: 'They are 42 minutes in.',
          categoryId: 'kroma.join.later',
          channelId: 'default',
        },
        android: { priority: 'normal' },
      },
    });
  });

  it('keeps a review on its own channel when it travels as data', () => {
    const review = notification({
      category: 'request_review',
      actions: [{ id: 'approve', href: '/api/a' }],
    });

    expect(fcmMessage(review, 'DEVICE-A')).toMatchObject({
      message: { data: { channelId: 'request_review' }, android: { priority: 'high' } },
    });
  });

  it('falls back to the default channel and demotes only a low-urgency push', () => {
    const high = fcmMessage(notification(), 'DEVICE-A') as {
      message: { android: { priority: string; notification: { channel_id: string } } };
    };
    expect(high.message.android.priority).toBe('high');
    expect(high.message.android.notification.channel_id).toBe('default');

    const low = fcmMessage(notification({ urgency: 'low' }), 'DEVICE-A') as {
      message: { android: { priority: string } };
    };
    expect(low.message.android.priority).toBe('normal');
  });

  it('never sets click_action: the app declares no intent-filter to resolve it', () => {
    const { message } = fcmMessage(notification(), 'DEVICE-A') as {
      message: { android: { notification: Record<string, unknown> } };
    };
    expect('click_action' in message.android.notification).toBe(false);
    expect('tag' in message.android.notification).toBe(false);
    expect('collapse_key' in message.android).toBe(false);
  });
});
