import { DeviceId } from '@kromatv/client';
import type { CastReceiver } from '@kromatv/client/cast';
import type { ActivityStore } from '@kromatv/widgets/activities';
import { act, render } from '@testing-library/react';
import { AppState } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { filmPlaying, television } from './television.fixture';

const held = vi.hoisted(() => {
  const user: { current: { id: string } | null } = { current: { id: 'u1' } };
  const active: { current: CastReceiver | null } = { current: null };
  const store: { current: ActivityStore | null } = { current: null };
  return {
    active,
    store,
    user,
    aim: vi.fn(async (_target: unknown) => undefined),
    device: vi.fn(async (): Promise<unknown> => ({ ipAddress: '192.0.2.7' })),
    redraws: new Set<() => void>(),
    session: {
      accounts: [{ serverUrl: 'https://attic', accessToken: 'long', user: { id: 'u1' } }],
      client: { sessionToken: 'short' },
      serverUrl: 'https://attic',
      get user() {
        return user.current;
      },
      requestLocale: () => 'fr',
    },
  };
});

vi.mock('@kromatv/ui', async () => {
  const { useEffect, useReducer } = await import('react');
  return {
    useCast: () => {
      const [, redraw] = useReducer((n: number) => n + 1, 0);
      useEffect(() => {
        held.redraws.add(redraw);
      }, []);
      return { active: held.active.current, position: () => 60_000 };
    },
  };
});
vi.mock('#mobile/lib/i18n', () => ({
  useT: () => (key: string, vars?: Record<string, string>) =>
    [key, ...Object.values(vars ?? {})].join(' '),
}));
vi.mock('#mobile/lib/session', () => ({
  useClient: () => ({ media: { artwork: { posterFor: () => 'https://attic/dune.jpg' } } }),
  useSession: () => held.session,
}));
vi.mock('#mobile/lib/device', () => ({
  requestHeaders: (locale: string) => ({ 'Accept-Language': locale }),
}));
vi.mock('#mobile/lib/google-cast/sdk', () => ({
  nativeGoogleCastSdk: () => ({ sessionDevice: held.device }),
}));
vi.mock('../../../modules/tv-remote', () => ({ aimRemote: held.aim }));
vi.mock('@kromatv/widgets/activities', () => ({
  get activities() {
    return held.store.current;
  },
}));

const { RemoteActivity } = await import('./remote-activity.component');

const SALON = television({ nowPlaying: filmPlaying() });
const CHROMECAST = { ...SALON, platform: 'googlecast' };

function lockScreen() {
  const store = {
    show: vi.fn<ActivityStore['show']>(() => Promise.reject(new Error('not allowed'))),
    end: vi.fn<ActivityStore['end']>(() => Promise.reject(new Error('no activity'))),
    onPress: () => () => undefined,
  };
  held.store.current = store;
  return store;
}

function drive(active: CastReceiver | null): void {
  held.active.current = active;
  act(() => held.redraws.forEach((redraw) => redraw()));
}

const hearAppState = vi.fn();

function appGoes(state: 'active' | 'background'): void {
  act(() => hearAppState.mock.calls.forEach(([, hear]) => hear(state)));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(AppState, 'addEventListener').mockImplementation(hearAppState);
  hearAppState.mockReset().mockReturnValue({ remove: () => undefined });
  held.redraws.clear();
  held.aim.mockClear();
  held.active.current = null;
  held.user.current = { id: 'u1' };
});

describe('the remote of a TV on the Lock Screen', () => {
  it('shows what plays there, and drives a KROMA TV through its server', () => {
    const { show, end } = lockScreen();
    held.active.current = SALON;

    render(<RemoteActivity />);
    drive({ ...SALON });
    vi.advanceTimersByTime(60_000);

    expect(show).toHaveBeenCalledWith({
      activity: expect.objectContaining({ kind: 'remote', title: 'Dune', elapsed: 60 }),
      picture: { url: 'https://attic/dune.jpg', file: expect.any(String) },
    });
    expect(end).not.toHaveBeenCalled();
    expect(held.aim.mock.calls).toEqual([
      [
        {
          device: 'Salon',
          playingOn: 'cast.playingOn Salon',
          kroma: {
            server: 'https://attic',
            receiver: 'tv-salon-01',
            token: 'short',
            accessToken: 'long',
            headers: { 'Accept-Language': 'fr' },
          },
        },
      ],
    ]);
  });

  it('drives a Google Cast device at its address on the network', async () => {
    lockScreen();
    held.active.current = CHROMECAST;

    render(<RemoteActivity />);
    await act(() => vi.advanceTimersByTimeAsync(0));

    expect(held.aim).toHaveBeenLastCalledWith(
      expect.objectContaining({ googleCast: { host: '192.0.2.7', item: 'dune' } }),
    );
  });

  it('waits for the address of the device it moves to, whatever the last one answers', async () => {
    lockScreen();
    held.active.current = CHROMECAST;
    render(<RemoteActivity />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    let answer: ((device: unknown) => void) | undefined;
    held.device
      .mockResolvedValueOnce({ ipAddress: '192.0.2.8' })
      .mockReturnValueOnce(new Promise((resolve) => (answer = resolve)));

    drive({ ...CHROMECAST, id: DeviceId.parse('googlecast.kitchen'), name: 'Kitchen' });
    drive({ ...CHROMECAST, id: DeviceId.parse('googlecast.bedroom'), name: 'Bedroom' });
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(held.aim).toHaveBeenLastCalledWith(
      expect.objectContaining({ device: 'Bedroom', googleCast: undefined }),
    );

    await act(async () => answer?.({ ipAddress: '192.0.2.9' }));
    expect(held.aim).toHaveBeenLastCalledWith(
      expect.objectContaining({ googleCast: { host: '192.0.2.9', item: 'dune' } }),
    );
  });

  it.each([
    ['the session is gone', () => Promise.reject(new Error('no session'))],
    ['the device gives none', () => Promise.resolve({ deviceId: 'tv' })],
  ])('drives nothing when no account is known, nor an address since %s', async (_why, answer) => {
    lockScreen();
    held.device.mockImplementationOnce(answer);
    held.user.current = null;
    held.active.current = CHROMECAST;

    render(<RemoteActivity />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    drive(SALON);

    const aimed = held.aim.mock.calls.map(([target]) => JSON.parse(JSON.stringify(target)));
    expect(aimed).toEqual(
      aimed.map(() => ({ device: 'Salon', playingOn: 'cast.playingOn Salon' })),
    );
  });

  it.each([
    ['is let go', null],
    ['plays nothing any more', television()],
  ])('is gone a moment after the TV %s', (_when, left) => {
    const { end } = lockScreen();
    held.active.current = SALON;
    render(<RemoteActivity />);

    drive(left);
    vi.advanceTimersByTime(7_999);
    expect(end).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);

    expect(end.mock.calls).toEqual([['remote']]);
    expect(held.aim).toHaveBeenLastCalledWith(null);
  });

  it('is left as it is while the app is not on screen', () => {
    const { show, end } = lockScreen();
    held.active.current = SALON;
    render(<RemoteActivity />);
    appGoes('background');
    show.mockClear();

    drive({ ...SALON, name: 'Bedroom' });
    drive(null);
    vi.advanceTimersByTime(60_000);

    expect(show).not.toHaveBeenCalled();
    expect(end).not.toHaveBeenCalled();
  });

  it('is gone with the account', () => {
    const { end } = lockScreen();
    held.active.current = SALON;
    const { unmount } = render(<RemoteActivity />);

    unmount();

    expect(end.mock.calls).toEqual([['remote']]);
    expect(held.aim).toHaveBeenLastCalledWith(null);
  });

  it('asks nothing of a phone without Live Activities', () => {
    held.store.current = null;
    held.active.current = SALON;

    render(<RemoteActivity />);

    expect(held.aim).not.toHaveBeenCalled();
  });
});
