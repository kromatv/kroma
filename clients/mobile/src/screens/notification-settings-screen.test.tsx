// @vitest-environment jsdom

import type { NotificationPrefs, PushBlocker } from '@kromatv/client/notifications';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openScreen, resetSignedInPhone, signedInPhone } from './signed-in-phone.fixture';

const push = vi.hoisted(() => {
  const blocker: { current: PushBlocker | null } = { current: null };
  return { blocker, subscribe: vi.fn(), unsubscribe: vi.fn(async () => undefined) };
});

vi.mock(
  'react-native-reanimated',
  async () => (await import('#mobile/lib/reanimated.fixture')).reanimatedStub,
);
vi.mock('expo-router', async () => (await import('./signed-in-phone.fixture')).routerStub);
vi.mock(
  'react-native-safe-area-context',
  async () => (await import('./signed-in-phone.fixture')).safeAreaStub,
);
vi.mock('@gorhom/bottom-sheet', () => ({}));
vi.mock('#mobile/lib/i18n', async () => (await import('./signed-in-phone.fixture')).i18nStub);
vi.mock('#mobile/lib/session', () => ({ useClient: () => signedInPhone.client }));
vi.mock('#mobile/lib/notifications/push', () => ({
  createNativePush: () => ({
    blocker: async () => push.blocker.current,
    subscribe: push.subscribe,
    endpoint: async () => 'grant-1',
    unsubscribe: push.unsubscribe,
  }),
}));

const { default: NotificationSettings } = await import('../app/(app)/settings/notifications');

const PREFS: NotificationPrefs = {
  categories: [
    { category: 'media', inApp: true, push: false },
    { category: 'system', inApp: false, push: true },
  ],
  types: [
    {
      type: 'media.added',
      category: 'media',
      label: 'A new title',
      inApp: true,
      push: false,
    },
  ],
};

const pushKey = (subscribed: 'subscribed' | 'not subscribed') => {
  signedInPhone.answers['/push/key'] = {
    publicKey: 'key',
    subscribed: subscribed === 'subscribed',
  };
};

const PUSH = 'push.title';
const phoneSwitch = () => screen.findByRole('switch', { name: PUSH });
const switches = async () => {
  await screen.findByText('notifications.category.media');
  return screen.getAllByRole('switch').filter((one) => one.getAttribute('aria-label') !== PUSH);
};

const isOn = async (on: 'true' | 'false') =>
  waitFor(async () => expect((await phoneSwitch()).getAttribute('aria-checked')).toBe(on));

beforeEach(() => {
  resetSignedInPhone();
  push.blocker.current = null;
  push.subscribe.mockReset().mockResolvedValue({ transport: 'relay', endpoint: 'grant-1' });
  push.unsubscribe.mockClear();
  pushKey('not subscribed');
  signedInPhone.answers['/push/subscribe'] = {};
  signedInPhone.answers['/notifications/prefs'] = PREFS;
});

describe('push on this phone', () => {
  it('turns on with one switch', async () => {
    openScreen(<NotificationSettings />);
    await isOn('false');
    await waitFor(() => expect(signedInPhone.asked).toContain('/push/key'));
    pushKey('subscribed');

    fireEvent.click(await phoneSwitch());

    await isOn('true');
    expect(push.subscribe).toHaveBeenCalledTimes(1);
    expect(signedInPhone.asked).toContain('/push/subscribe');
  });

  it('turns off with the same switch', async () => {
    pushKey('subscribed');
    openScreen(<NotificationSettings />);
    await isOn('true');
    pushKey('not subscribed');

    fireEvent.click(await phoneSwitch());

    await isOn('false');
    expect(push.unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('says why this phone cannot have it, and locks the switch', async () => {
    push.blocker.current = 'needs-rebuild';

    openScreen(<NotificationSettings />);

    expect(await screen.findByText('push.blocked.needsRebuild')).toBeTruthy();
    expect((await phoneSwitch()).getAttribute('aria-disabled')).toBe('true');
  });

  it('says why the phone refused once it was asked', async () => {
    push.subscribe.mockRejectedValue(new Error('denied'));
    openScreen(<NotificationSettings />);

    fireEvent.click(await phoneSwitch());

    expect(await screen.findByText('push.blocked.denied')).toBeTruthy();
  });

  it('says that it failed when the server did', async () => {
    Reflect.deleteProperty(signedInPhone.answers, '/push/subscribe');
    openScreen(<NotificationSettings />);

    fireEvent.click(await phoneSwitch());

    expect(await screen.findByText('push.failed')).toBeTruthy();
  });

  it('says that the phone blocks it once turning it on showed so', async () => {
    openScreen(<NotificationSettings />);
    const turnOn = await phoneSwitch();
    push.subscribe.mockImplementation(async () => {
      push.blocker.current = 'denied';
      return { transport: 'relay', endpoint: 'grant-1' };
    });

    fireEvent.click(turnOn);

    expect(await screen.findByText('push.blocked.denied')).toBeTruthy();
    expect((await phoneSwitch()).getAttribute('aria-disabled')).toBe('true');
  });

  it('forgets the last failure once push is on', async () => {
    push.subscribe.mockRejectedValueOnce(new Error('denied'));
    openScreen(<NotificationSettings />);
    fireEvent.click(await phoneSwitch());
    await screen.findByText('push.blocked.denied');
    pushKey('subscribed');

    fireEvent.click(await phoneSwitch());

    await isOn('true');
    expect(screen.queryByText('push.blocked.denied')).toBeNull();
  });
});

describe('what an account is told about', () => {
  const saved = vi.fn();

  beforeEach(() => {
    saved.mockReset().mockResolvedValue(PREFS);
    vi.spyOn(signedInPhone.client.notifications, 'setPrefs').mockImplementation(saved);
  });

  it('lists each category, and the kinds under it', async () => {
    openScreen(<NotificationSettings />);

    expect(await screen.findByText('A new title')).toBeTruthy();
    expect(screen.getByText('notifications.category.media')).toBeTruthy();
    expect(screen.getByText('notifications.category.system')).toBeTruthy();
    expect(screen.getAllByText('notifications.categoryHint')).toHaveLength(1);
  });

  it('shows only the switch of this phone until the server answers', () => {
    openScreen(<NotificationSettings />);

    expect(screen.getAllByRole('switch')).toHaveLength(1);
  });

  it('gives a category and a kind one switch in the app and one for push', async () => {
    openScreen(<NotificationSettings />);

    const states = (await switches()).map((entry) => entry.getAttribute('aria-checked'));

    expect(states).toEqual(['true', 'false', 'true', 'false', 'false', 'true']);
  });

  it.each([
    [0, { categories: [{ category: 'media', inApp: false, push: false }] }],
    [1, { categories: [{ category: 'media', inApp: true, push: true }] }],
    [2, { types: [{ type: 'media.added', inApp: false, push: false }] }],
    [3, { types: [{ type: 'media.added', inApp: true, push: true }] }],
  ])('saves only what switch %i changed', async (at, update) => {
    openScreen(<NotificationSettings />);

    fireEvent.click((await switches())[at] ?? document.body);

    await waitFor(() => expect(saved).toHaveBeenCalledWith(update));
  });

  it('shows what the server kept, without asking it again', async () => {
    saved.mockResolvedValue({
      categories: [{ category: 'media', inApp: false, push: false }],
      types: [],
    });
    openScreen(<NotificationSettings />);

    fireEvent.click((await switches())[0] ?? document.body);

    await waitFor(async () => expect(await switches()).toHaveLength(2));
    expect(signedInPhone.asked.filter((path) => path === '/notifications/prefs')).toHaveLength(1);
  });
});
