import { AppPlatformContext } from '@kromatv/app';
import { testPlatform } from '@kromatv/app/test';
import { heldRoom, roomServer, roomSocket } from '@kromatv/core/test';
import { type Room, RoomId } from '@kromatv/client/together';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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

const BUFFERING: Partial<Engine> = { ready: true, waiting: true, waitReason: 'buffering' };
const CAN_PLAY: Partial<Engine> = { ready: true, waiting: false, waitReason: null };

describe('useWebRoomSession', () => {
  it('runs no session without a room', () => {
    const { hook, socket } = open(null);

    expect(hook.result.current).toBeNull();
    expect(socket.heard.listener).toBeNull();
  });

  it.each([CAN_PLAY, BUFFERING])('tells nobody what a player alone is doing: %j', async (state) => {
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

  it.each<[string, Partial<Engine>, string[]]>([
    ['tells the room once this player can play', CAN_PLAY, ['loading', 'watching']],
    ['tells the room when this player runs out of data', BUFFERING, ['loading', 'stalled']],
    ['says nothing while it waits for its first frames', { ready: true }, ['loading']],
    ['says nothing before the player is ready', { ...CAN_PLAY, ready: false }, ['loading']],
  ])('%s', async (_, now, said) => {
    const { hook, states } = open();

    hook.rerender({ pb: engine(now), pip: false });

    expect(await states()).toEqual(said);
  });

  it.each<[string, DocumentVisibilityState[], { pip: boolean }, string[]]>([
    ['tells the room when the tab goes away', ['hidden'], { pip: false }, ['loading', 'away']],
    [
      'tells the room when the tab comes back',
      ['hidden', 'visible'],
      { pip: false },
      ['loading', 'away', 'watching'],
    ],
    ['keeps watching while the picture floats', ['hidden'], { pip: true }, ['loading']],
  ])('%s', async (...[, tabs, window, said]) => {
    const { states } = open(heldRoom(), { pb: engine(), ...window });

    for (const state of tabs) {
      act(() => tab(state));
    }

    expect(await states()).toEqual(said);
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

type Opened = ReturnType<typeof open>;

function video({ paused }: { paused: boolean }) {
  const el = document.createElement('video');
  const now = { paused };
  Object.defineProperty(el, 'paused', { get: () => now.paused });
  document.body.append(el);
  const says = (event: 'play' | 'pause') => act(() => void el.dispatchEvent(new Event(event)));
  return { el, now, says };
}

function shownIn(room: Room | null, start: { paused: boolean }) {
  const shown = video(start);
  const pb = engine({ videoRef: { current: shown.el } });
  return { shown, ...open(room, { pb, pip: false }) };
}

describe('useWebRoomSession, played or paused without the controls', () => {
  it('asks the room to pause when the person pauses with a media key', () => {
    const anchor = { positionMs: 30_000, atServerMs: Date.now() };
    const { shown, commands } = shownIn(heldRoom({ phase: 'playing', anchor }), { paused: false });
    shown.says('play');
    shown.now.paused = true;

    shown.says('pause');

    expect(commands.map(({ type }) => type)).toEqual(['pause']);
  });

  it('asks the room to play when the person plays from the picture in picture window', () => {
    const { shown, commands } = shownIn(heldRoom(), { paused: true });
    shown.now.paused = false;

    shown.says('play');

    expect(commands.map(({ type }) => type)).toEqual(['play']);
  });

  it.each<[string, Room | null, (hook: Opened['hook']) => unknown]>([
    ['as the player closed', heldRoom(), (hook) => hook.unmount()],
    ['once the person left the room', heldRoom(), (hook) => hook.result.current?.leave()],
    ['without a room', null, () => undefined],
  ])('asks nothing %s', async (_, room, happen) => {
    const { shown, hook, commands } = shownIn(room, { paused: true });
    await act(async () => void (await happen(hook)));
    shown.now.paused = false;

    shown.says('play');

    expect(commands).toEqual([]);
  });
});
