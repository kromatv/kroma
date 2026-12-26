// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminDestination } from '#mobile/lib/admin-routes';

const SHOW: AdminDestination = { kind: 'screen', href: '/show/abc' };

const session = vi.hoisted(() => ({
  status: 'signedIn' as string,
  client: {
    baseUrl: 'http://kroma.test',
    notifications: {
      push: {
        subscribe: vi.fn(async () => ({})),
        seal: vi.fn(async () => ({ sealAnswer: 'answer' })),
        unsubscribe: vi.fn(async () => undefined),
      },
    },
  },
}));
vi.mock('#mobile/lib/session', () => ({ useSession: () => session }));

const translator = vi.hoisted(() => ({ current: (key: string) => key }));
vi.mock('#mobile/lib/i18n', () => ({ useT: () => translator.current }));
vi.mock('#mobile/lib/device', () => ({ deviceLabel: () => 'iPhone 17 Pro' }));

const push = vi.hoisted(() => vi.fn());
vi.mock('expo-router', () => ({ useRouter: () => ({ push }) }));

const notifications = vi.hoisted(() => ({
  setNotificationHandler: vi.fn(),
  getLastNotificationResponse: vi.fn(() => null as unknown),
  clearLastNotificationResponse: vi.fn(),
  addNotificationResponseReceivedListener: vi.fn(() => ({ remove: vi.fn() })),
}));
const native = vi.hoisted(() => ({ module: null as unknown }));
vi.mock('./native', () => ({ push: () => native.module }));

const labels = vi.hoisted(() => ({
  registerCategories: vi.fn(async () => undefined),
  registerAndroidChannels: vi.fn(async () => undefined),
}));
const seal = vi.hoisted(() => {
  const accept = vi.fn(async () => undefined);
  return {
    accept,
    offer: vi.fn(async () => ({ sealOffer: 'offer', accept })),
    covers: vi.fn(async () => true),
  };
});
vi.mock('./push', () => ({
  ...labels,
  nativePush: { endpoint: async () => 'v1.kept', sealing: seal },
}));

const refreshGrant = vi.hoisted(() => vi.fn());
vi.mock('./relay', () => ({ refreshGrant }));

const handleTap = vi.hoisted(() => vi.fn(async (): Promise<AdminDestination | null> => null));
vi.mock('./taps', () => ({ handleTap }));

const { usePushUpkeep, usePushLabels } = await import('./use-push.hook');
const { usePushTaps } = await import('./use-push-taps.hook');

const settle = () => new Promise((r) => setTimeout(r, 0));

async function freshLaunch(): Promise<typeof usePushTaps> {
  vi.resetModules();
  return (await import('./use-push-taps.hook')).usePushTaps;
}

beforeEach(() => {
  notifications.clearLastNotificationResponse.mockImplementation(() => {
    notifications.getLastNotificationResponse.mockReturnValue(null);
  });
  session.status = 'signedIn';
  native.module = notifications;
  translator.current = (key: string) => key;
  handleTap.mockClear().mockResolvedValue(SHOW);
  refreshGrant.mockReset().mockResolvedValue(null);
  session.client.notifications.push.subscribe.mockClear().mockResolvedValue({});
  seal.covers.mockClear().mockResolvedValue(true);
  session.client.notifications.push.unsubscribe.mockClear().mockResolvedValue(undefined);
  notifications.getLastNotificationResponse.mockClear().mockReturnValue(null);
});

describe('keeping the OS labels in the app language', () => {
  it('hands the translator over and registers the categories and channels', () => {
    renderHook(() => usePushLabels());
    expect(labels.registerCategories).toHaveBeenCalledWith(translator.current);
    expect(labels.registerAndroidChannels).toHaveBeenCalledWith(translator.current);
    expect(labels.registerCategories).toHaveBeenCalledTimes(1);
    expect(labels.registerAndroidChannels).toHaveBeenCalledTimes(1);
  });

  it('re-registers when the language changes, and not otherwise', () => {
    const { rerender } = renderHook(() => usePushLabels());
    rerender();
    expect(labels.registerCategories).toHaveBeenCalledTimes(1);

    translator.current = (key: string) => `fr:${key}`;
    rerender();
    expect(labels.registerCategories).toHaveBeenCalledTimes(2);
  });
});

describe('keeping the grant alive', () => {
  it('does nothing while the stored grant has time left', async () => {
    renderHook(() => usePushUpkeep());
    await settle();
    expect(session.client.notifications.push.subscribe).not.toHaveBeenCalled();
  });

  it('registers the replacement, then adopts it, then retires the old row', async () => {
    const commit = vi.fn(async () => undefined);
    refreshGrant.mockResolvedValue({ grant: 'v1.new', previous: 'v1.old', commit });

    renderHook(() => usePushUpkeep());
    await settle();

    expect(session.client.notifications.push.subscribe).toHaveBeenCalledWith({
      transport: 'relay',
      endpoint: 'v1.new',
      device: 'iPhone 17 Pro',
      sealOffer: 'offer',
    });
    expect(commit).toHaveBeenCalled();
    expect(session.client.notifications.push.unsubscribe).toHaveBeenCalledWith('v1.old');
  });

  it('does not adopt a grant the server refused', async () => {
    const commit = vi.fn(async () => undefined);
    refreshGrant.mockResolvedValue({ grant: 'v1.new', previous: 'v1.old', commit });
    session.client.notifications.push.subscribe.mockRejectedValue(new Error('offline'));

    renderHook(() => usePushUpkeep());
    await settle();

    expect(commit).not.toHaveBeenCalled();
    expect(session.client.notifications.push.unsubscribe).not.toHaveBeenCalled();
  });

  it('keeps the new grant even when retiring the old row fails', async () => {
    const commit = vi.fn(async () => undefined);
    refreshGrant.mockResolvedValue({ grant: 'v1.new', previous: 'v1.old', commit });
    session.client.notifications.push.unsubscribe.mockRejectedValue(new Error('offline'));

    renderHook(() => usePushUpkeep());
    await settle();

    expect(commit).toHaveBeenCalled();
  });

  it('seals a registration made before the app or its server could', async () => {
    seal.covers.mockResolvedValue(false);

    renderHook(() => usePushUpkeep());
    await settle();

    expect(session.client.notifications.push.seal).toHaveBeenLastCalledWith({
      endpoint: 'v1.kept',
      sealOffer: 'offer',
    });
    expect(seal.accept).toHaveBeenCalledWith('answer', {
      server: 'http://kroma.test',
      endpoint: 'v1.kept',
    });
  });

  it('stops when the account that started it is gone', async () => {
    seal.covers.mockResolvedValue(false);

    renderHook(() => usePushUpkeep()).unmount();
    await settle();

    expect(session.client.notifications.push.seal).not.toHaveBeenCalled();
  });

  it('stays out of it while signed out', async () => {
    session.status = 'signedOut';
    renderHook(() => usePushUpkeep());
    await settle();
    expect(refreshGrant).not.toHaveBeenCalled();
  });
});

describe('routing a tap', () => {
  it('acts on the tap that cold-started the app', async () => {
    notifications.getLastNotificationResponse.mockReturnValue({ id: 'cold' });
    const taps = await freshLaunch();

    renderHook(() => taps());
    await settle();

    expect(handleTap).toHaveBeenCalledTimes(1);
    expect(push).toHaveBeenCalledWith('/show/abc');
  });

  it('does NOT act on it again when the hook re-runs', async () => {
    // `getLastNotificationResponse` keeps its answer for the life of the JavaScript context.
    notifications.getLastNotificationResponse.mockReturnValue({ id: 'cold' });
    const taps = await freshLaunch();

    const first = renderHook(() => taps());
    await settle();
    expect(handleTap).toHaveBeenCalledTimes(1);
    first.unmount();

    session.client = { ...session.client };
    renderHook(() => taps());
    await settle();

    expect(handleTap).toHaveBeenCalledTimes(1);
  });

  it('acts on it once where the build cannot forget it, whoever signs in next', async () => {
    notifications.clearLastNotificationResponse.mockImplementation(() => {
      throw new Error('not in this build');
    });
    notifications.getLastNotificationResponse.mockReturnValue({ id: 'cold' });
    const taps = await freshLaunch();

    const { rerender } = renderHook(() => taps());
    session.client = { ...session.client };
    rerender();
    await settle();

    expect(handleTap).toHaveBeenCalledTimes(1);
  });

  it('listens for taps while the app is running', async () => {
    const taps = await freshLaunch();
    renderHook(() => taps());
    await settle();
    expect(notifications.addNotificationResponseReceivedListener).toHaveBeenCalled();
  });

  it('does not navigate when the tap has no screen on this app', async () => {
    notifications.getLastNotificationResponse.mockReturnValue({ id: 'cold' });
    handleTap.mockResolvedValue(null);
    const taps = await freshLaunch();

    renderHook(() => taps());
    await settle();

    expect(push).not.toHaveBeenCalled();
  });

  it('routes a tap that arrives while the app is running', async () => {
    const taps = await freshLaunch();
    renderHook(() => taps());
    await settle();

    const [listen] = notifications.addNotificationResponseReceivedListener.mock
      .calls[0] as unknown as [(response: unknown) => void];
    listen({ id: 'live' });
    await settle();
    expect(push).toHaveBeenCalledWith('/show/abc');
  });

  it('shows an arriving push without making a noise about it', async () => {
    const taps = await freshLaunch();
    renderHook(() => taps());
    await settle();

    const handler = notifications.setNotificationHandler.mock.calls[0]?.[0] as {
      handleNotification: () => Promise<Record<string, boolean>>;
    };
    expect(await handler.handleNotification()).toEqual({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: true,
    });
  });

  it('does nothing at all on a build with no native push module', async () => {
    native.module = null;
    notifications.getLastNotificationResponse.mockReturnValue({ id: 'cold' });
    const taps = await freshLaunch();

    renderHook(() => taps());
    await settle();

    expect(handleTap).not.toHaveBeenCalled();
    expect(notifications.addNotificationResponseReceivedListener).not.toHaveBeenCalled();
  });

  it('stays out of it while signed out', async () => {
    session.status = 'signedOut';
    const taps = await freshLaunch();

    renderHook(() => taps());
    await settle();

    expect(notifications.setNotificationHandler).not.toHaveBeenCalled();
  });

  it('does not start listening when the screen goes away mid-tap', async () => {
    const tap: { fire: ((destination: AdminDestination | null) => void) | null } = { fire: null };
    handleTap.mockReturnValue(
      new Promise<AdminDestination | null>((resolve) => {
        tap.fire = resolve;
      }),
    );
    notifications.getLastNotificationResponse.mockReturnValue({ id: 'cold' });
    const taps = await freshLaunch();

    const { unmount } = renderHook(() => taps());
    await vi.waitFor(() => expect(handleTap).toHaveBeenCalled());

    unmount();
    tap.fire?.(SHOW);
    for (let i = 0; i < 20; i += 1) {
      await Promise.resolve();
    }

    expect(push).not.toHaveBeenCalled();
    expect(notifications.addNotificationResponseReceivedListener).not.toHaveBeenCalled();
  });
});
