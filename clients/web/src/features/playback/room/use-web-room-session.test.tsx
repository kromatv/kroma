// @vitest-environment jsdom
import { AppPlatformContext } from '@kromatv/app';
import { testPlatform } from '@kromatv/app/test';
import { heldRoom, roomServer, roomSocket } from '@kromatv/core/test';
import { type Room, RoomId } from '@kromatv/client/together';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SeekRoute, VideoPlayback } from '#web/features/playback/engine/video-engine';
import { createWebTestClient } from '#web/shared/lib/providers/web-runtime.fixture';

const wire = vi.hoisted((): { socket: ReturnType<typeof roomSocket> | null } => ({ socket: null }));

vi.mock('@kromatv/client/events', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  KromaEvents: class {
    private stop: (() => void) | null = null;
    private readonly handlers: Parameters<ReturnType<typeof roomSocket>['listen']>[0];

    constructor(_base: string, handlers: Parameters<ReturnType<typeof roomSocket>['listen']>[0]) {
      this.handlers = handlers;
    }

    connect() {
      if (!wire.socket) {
        throw new Error('no socket to listen on');
      }
      this.stop = wire.socket.listen(this.handlers);
    }

    close() {
      this.stop?.();
    }
  },
}));

const { heldStartIn, useWebRoomSession } =
  await import('#web/features/playback/room/use-web-room-session.hook');

type Engine = Pick<
  VideoPlayback,
  | 'videoRef'
  | 'getPosition'
  | 'dur'
  | 'play'
  | 'pause'
  | 'seekTo'
  | 'ready'
  | 'waiting'
  | 'waitReason'
>;

interface Opening {
  pb: Engine;
  pip: boolean;
}

function engine(over: Partial<Engine> = {}): Engine {
  return {
    videoRef: { current: null },
    getPosition: () => 30,
    dur: 120,
    play: vi.fn(),
    pause: vi.fn(),
    seekTo: vi.fn((): SeekRoute => 'none'),
    ready: false,
    waiting: true,
    waitReason: 'loading',
    ...over,
  };
}

function tab(state: DocumentVisibilityState) {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  document.dispatchEvent(new Event('visibilitychange'));
}

function open(room: Room | null = heldRoom(), first: Opening = { pb: engine(), pip: false }) {
  const api = roomServer(room ?? heldRoom());
  const socket = roomSocket();
  wire.socket = socket;
  const client = createWebTestClient({ together: api.together, server: api.server });
  const platform = testPlatform({ client });
  const wrapper = ({ children }: { children?: ReactNode }) => (
    <AppPlatformContext value={platform}>{children}</AppPlatformContext>
  );
  const hook = renderHook(
    ({ pb, pip }: Opening) => useWebRoomSession({ room, viewer: null, pb, pip }),
    {
      wrapper,
      initialProps: first,
    },
  );
  const states = async () => {
    await act(() => vi.advanceTimersByTimeAsync(0));
    return api.reports.map(({ state }) => state);
  };
  return { hook, socket, states, ...api };
}

beforeEach(() => {
  vi.useFakeTimers();
  tab('visible');
});

afterEach(() => {
  Reflect.deleteProperty(document, 'visibilityState');
});

describe('heldStartIn', () => {
  it('holds nothing without a room', () => {
    expect(heldStartIn(null)).toBeUndefined();
  });

  it('starts where a paused room stands', () => {
    expect(heldStartIn(heldRoom())).toEqual({ atSec: 30 });
  });

  it('starts where a playing room has come to by now', () => {
    vi.setSystemTime(50_000);
    const room = heldRoom({ phase: 'playing', anchor: { positionMs: 10_000, atServerMs: 45_000 } });

    expect(heldStartIn(room)).toEqual({ atSec: 15 });
  });
});

describe('useWebRoomSession', () => {
  it('runs no session without a room', () => {
    const { hook, socket } = open(null);

    expect(hook.result.current).toBeNull();
    expect(socket.heard.listener).toBeNull();
  });

  it.each<Partial<Engine>>([
    { ready: true, waiting: false, waitReason: null },
    { ready: true, waiting: true, waitReason: 'buffering' },
  ])('tells nobody what a player alone is doing: %j', async (state) => {
    const { hook, states } = open(null);

    hook.rerender({ pb: engine(state), pip: false });

    expect(await states()).toEqual([]);
  });

  it('listens to the room as the player opens', () => {
    const { hook, socket } = open();

    expect(hook.result.current).not.toBeNull();
    expect(socket.heard.listener).not.toBeNull();
  });

  it('keeps one session while the player draws again', () => {
    const { hook } = open();
    const first = hook.result.current;

    hook.rerender({ pb: engine(), pip: false });

    expect(hook.result.current).toBe(first);
  });

  it('stops listening to the room as the player closes', () => {
    const { hook, socket, together } = open();

    hook.unmount();
    vi.advanceTimersByTime(1999);

    expect(socket.heard.closes).toBe(1);
    expect(together.leave).not.toHaveBeenCalled();
  });

  it('leaves the room two seconds after the player closes', () => {
    const { hook, together } = open();

    hook.unmount();
    vi.advanceTimersByTime(2000);

    expect(together.leave).toHaveBeenCalledWith('room-1', expect.any(String));
  });

  it('leaves a room only once when the person left it before the player closed', async () => {
    const { hook, together } = open();
    await act(async () => {
      await hook.result.current?.leave();
    });

    hook.unmount();
    vi.advanceTimersByTime(2000);

    expect(together.leave).toHaveBeenCalledTimes(1);
  });

  it('keeps its place in the room when a player opens in it again at once', () => {
    const first = open();
    first.hook.unmount();
    open();

    vi.advanceTimersByTime(2000);

    expect(first.together.leave).not.toHaveBeenCalled();
  });

  it('still leaves a room when the player that opens next is in another', () => {
    const first = open();
    first.hook.unmount();
    open(heldRoom({ id: RoomId.parse('room-2') }));

    vi.advanceTimersByTime(2000);

    expect(first.together.leave).toHaveBeenCalledWith('room-1', expect.any(String));
  });

  it('says it is loading while the player opens', async () => {
    const { states } = open();

    expect(await states()).toEqual(['loading']);
  });

  it('tells the room once this player can play', async () => {
    const { hook, states } = open();

    hook.rerender({ pb: engine({ ready: true, waiting: false, waitReason: null }), pip: false });

    expect(await states()).toEqual(['loading', 'watching']);
  });

  it('tells the room when this player runs out of data', async () => {
    const { hook, states } = open();

    hook.rerender({
      pb: engine({ ready: true, waiting: true, waitReason: 'buffering' }),
      pip: false,
    });

    expect(await states()).toEqual(['loading', 'stalled']);
  });

  it('says nothing while the player is still waiting for its first frames', async () => {
    const { hook, states } = open();

    hook.rerender({
      pb: engine({ ready: true, waiting: true, waitReason: 'loading' }),
      pip: false,
    });

    expect(await states()).toEqual(['loading']);
  });

  it('says nothing before the player is ready', async () => {
    const { hook, states } = open();

    hook.rerender({ pb: engine({ ready: false, waiting: false, waitReason: null }), pip: false });

    expect(await states()).toEqual(['loading']);
  });

  it('tells the room when the tab goes to the background', async () => {
    const { states } = open();

    act(() => tab('hidden'));

    expect(await states()).toEqual(['loading', 'away']);
  });

  it('tells the room when the tab comes back', async () => {
    const { states } = open();
    act(() => tab('hidden'));

    act(() => tab('visible'));

    expect(await states()).toEqual(['loading', 'away', 'watching']);
  });

  it('keeps watching in a hidden tab while the picture floats', async () => {
    const { states } = open(heldRoom(), { pb: engine(), pip: true });

    act(() => tab('hidden'));

    expect(await states()).toEqual(['loading']);
  });

  it('says nothing of a tab that was never hidden', async () => {
    const { hook, states } = open();

    hook.rerender({ pb: engine(), pip: true });

    expect(await states()).toEqual(['loading']);
  });

  it('drives the player through the engine the controls use', () => {
    const pb = engine();
    const { socket } = open(
      heldRoom({ phase: 'playing', anchor: { positionMs: 30_000, atServerMs: Date.now() } }),
      {
        pb,
        pip: false,
      },
    );

    act(() => socket.heard.listener?.onOpen());

    expect(pb.play).toHaveBeenCalled();
  });
});

function video({ paused }: { paused: boolean }) {
  const el = document.createElement('video');
  const now = { paused };
  Object.defineProperty(el, 'paused', { get: () => now.paused });
  document.body.append(el);
  return { el, now };
}

describe('useWebRoomSession, played or paused without the controls', () => {
  it('asks the room to pause when the person pauses with a media key', () => {
    const shown = video({ paused: false });
    const playing = heldRoom({
      phase: 'playing',
      anchor: { positionMs: 30_000, atServerMs: Date.now() },
    });
    const { commands } = open(playing, {
      pb: engine({ videoRef: { current: shown.el } }),
      pip: false,
    });
    shown.now.paused = true;

    act(() => {
      shown.el.dispatchEvent(new Event('pause'));
    });

    expect(commands.map(({ type }) => type)).toEqual(['pause']);
  });

  it('asks the room to play when the person plays from the picture in picture window', () => {
    const shown = video({ paused: true });
    const { commands } = open(heldRoom(), {
      pb: engine({ videoRef: { current: shown.el } }),
      pip: true,
    });
    shown.now.paused = false;

    act(() => {
      shown.el.dispatchEvent(new Event('play'));
    });

    expect(commands.map(({ type }) => type)).toEqual(['play']);
  });

  it('stops listening as the player closes', () => {
    const shown = video({ paused: true });
    const { hook, commands } = open(heldRoom(), {
      pb: engine({ videoRef: { current: shown.el } }),
      pip: false,
    });
    hook.unmount();
    shown.now.paused = false;

    shown.el.dispatchEvent(new Event('play'));

    expect(commands).toEqual([]);
  });

  it('asks nothing of the room once the person left it', async () => {
    const shown = video({ paused: true });
    const { hook, commands } = open(heldRoom(), {
      pb: engine({ videoRef: { current: shown.el } }),
      pip: false,
    });
    await act(async () => {
      await hook.result.current?.leave();
    });
    shown.now.paused = false;

    act(() => {
      shown.el.dispatchEvent(new Event('play'));
    });

    expect(commands).toEqual([]);
  });

  it('listens to nothing without a room', () => {
    const shown = video({ paused: true });
    const { commands } = open(null, {
      pb: engine({ videoRef: { current: shown.el } }),
      pip: false,
    });
    shown.now.paused = false;

    shown.el.dispatchEvent(new Event('play'));

    expect(commands).toEqual([]);
  });
});
