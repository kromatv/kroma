// @vitest-environment jsdom
import { AppPlatformContext } from '@kromatv/app';
import { testPlatform } from '@kromatv/app/test';
import { heldRoom, roomServer } from '@kromatv/core/test';
import type { UserId } from '@kromatv/client/accounts';
import { createQueryClient } from '@kromatv/client/query';
import { PeerId, RoomMember } from '@kromatv/client/together';
import type { CallMedia, RoomFrameListener } from '@kromatv/core';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { AppState } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { stillEngine } from '#mobile/player/room/room.fixture';

const wire = vi.hoisted((): { heard: RoomFrameListener | null } => ({ heard: null }));

vi.mock('@kromatv/client/events', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  KromaEvents: class {
    constructor(_base: string, listener: RoomFrameListener) {
      wire.heard = listener;
    }

    connect() {
      wire.heard?.onOpen();
    }

    close() {
      wire.heard = null;
    }
  },
}));

const { useRoomPlayer } = await import('#mobile/player/room/use-room-player.hook');

function app(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

const heldAt = (positionMs: number) => heldRoom({ anchor: { positionMs, atServerMs: 0 } });

const MAX = RoomMember.parse({ userId: 'u-max', name: 'Max', state: 'watching' });

function opened(room = heldRoom(), callMedia?: CallMedia, viewer: UserId | null = null) {
  const api = roomServer(room);
  const client = createQueryClient({ baseUrl: 'http://kroma.test', fetch: vi.fn() });
  Object.assign(client.together, api.together);
  Object.assign(client.server, api.server);
  const platform = testPlatform({ client, callMedia });
  const wrapper = ({ children }: { children?: ReactNode }) => (
    <AppPlatformContext value={platform}>{children}</AppPlatformContext>
  );
  const hook = renderHook(() => useRoomPlayer(room, viewer), { wrapper });
  const states = async () => {
    await act(() => Promise.resolve());
    return api.reports.map(({ state }) => state);
  };
  return { hook, states, ...api };
}

function drawn(hook: ReturnType<typeof opened>['hook'], over: Parameters<typeof stillEngine>[0]) {
  act(() => {
    hook.result.current.player.drive(stillEngine(over));
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  app('visible');
});

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(document, 'visibilityState');
});

describe('useRoomPlayer', () => {
  it('runs the session of the room while the player is mounted', () => {
    const { hook } = opened();

    expect(hook.result.current.session).not.toBeNull();
    expect(wire.heard).not.toBeNull();
  });

  it('tells the room once the engine can play', async () => {
    const { hook, states } = opened(heldAt(40_000));

    drawn(hook, {});

    expect(await states()).toEqual(['loading', 'watching']);
  });

  it('tells the room when the app goes to the background', async () => {
    const { states } = opened();

    act(() => app('hidden'));

    expect(await states()).toEqual(['loading', 'away']);
  });

  it('tells the room when a phone call covers the app', async () => {
    const { states } = opened();

    vi.spyOn(AppState, 'currentState', 'get').mockReturnValue('inactive');
    act(() => app('visible'));

    expect(await states()).toEqual(['loading', 'away']);
  });

  it('keeps watching in the background while the picture shows elsewhere', async () => {
    const { hook, states } = opened(heldAt(0));
    act(() => hook.result.current.see(true));

    act(() => app('hidden'));

    expect(await states()).toEqual(['loading']);
  });

  it('asks the room to play when the person plays outside the player', () => {
    const { hook, commands } = opened();
    drawn(hook, {});

    drawn(hook, { playing: true });

    expect(commands).toEqual([{ type: 'play', seq: 4 }]);
  });

  it('asks the room to pause when the person pauses outside the player', () => {
    const { hook, commands } = opened(heldRoom({ phase: 'playing' }));
    drawn(hook, { playing: true });
    drawn(hook, { playing: true, cur: 31 });

    drawn(hook, {});

    expect(commands).toEqual([{ type: 'pause', seq: 4, positionMs: 40_000 }]);
  });

  it('opens no call on a phone with no sound for one', async () => {
    const { hook } = opened();

    await act(() => Promise.resolve());

    expect(hook.result.current.call?.snapshot().open).toBe(false);
  });

  it('runs the room call beside the session', async () => {
    const sound: CallMedia = { microphone: () => Promise.resolve('refused'), connect: vi.fn() };
    const { hook } = opened(heldRoom(), sound);

    await act(() => Promise.resolve());

    expect(hook.result.current.call?.snapshot().open).toBe(true);
  });

  it('turns the camera off while the app is in the background', async () => {
    const camera = { picture: { id: 'mine' }, stop: vi.fn() };
    const call = { peer: PeerId.parse('tmax'), mic: false, camera: true };
    const media: CallMedia = {
      microphone: () => Promise.resolve('refused'),
      camera: () => Promise.resolve(camera),
      connect: vi.fn(),
    };
    const { hook, together } = opened(heldRoom({ members: [MAX] }), media, MAX.userId);
    together.call.mockResolvedValue(heldRoom({ members: [{ ...MAX, call }] }));
    await act(() => Promise.resolve());
    await act(async () => hook.result.current.call?.show());
    const before = hook.result.current.call?.snapshot().camera;

    act(() => app('hidden'));

    expect([before, hook.result.current.call?.snapshot().camera]).toEqual(['on', 'off']);
    expect(camera.stop).toHaveBeenCalledOnce();
  });

  it('asks the room nothing for what the person does while away', () => {
    const { hook, commands } = opened();
    drawn(hook, {});
    act(() => app('hidden'));

    drawn(hook, { playing: true });

    expect(commands).toEqual([]);
  });
});
