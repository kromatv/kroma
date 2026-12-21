// @vitest-environment jsdom
import { ItemId } from '@kromatv/client/media';
import type { RoomSession } from '@kromatv/core';
import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { heldRoom, startedSession } from '#app/features/together/room/room.fixture';
import { type RoomNextOptions, useRoomNext } from '#app/features/together/room/use-room-next.hook';

const ANA = { userId: 'u-ana', name: 'Ana' };
const TITLE = ItemId.parse('m1');
const NEXT = ItemId.parse('m2');

const running: RoomSession[] = [];

function options(over: Partial<RoomNextOptions> = {}): RoomNextOptions {
  return { itemId: TITLE, next: { id: NEXT }, alone: vi.fn(), follow: vi.fn(), ...over };
}

function inRoom(over: Partial<RoomNextOptions> = {}) {
  const started = startedSession();
  running.push(started.session);
  const given = options(over);
  const hook = renderHook(() => useRoomNext(started.session, given));
  const hear = (room: object, kind = 'watch') =>
    act(() => {
      started.send({ type: 'together.room', room, change: { by: ANA, kind } });
    });
  return { ...started, hook, given, hear };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

describe('useRoomNext away from a room', () => {
  it('plays the next title alone', () => {
    const given = options();
    const { result } = renderHook(() => useRoomNext(null, given));

    result.current.playNext?.();

    expect(given.alone).toHaveBeenCalledWith(NEXT);
  });

  it('offers no next title without one', () => {
    const { result } = renderHook(() => useRoomNext(null, options({ next: null })));

    expect(result.current.playNext).toBeUndefined();
  });

  it('calls off no countdown', () => {
    const { result } = renderHook(() => useRoomNext(null, options()));

    expect(result.current.calledOff).toBeNull();
  });
});

describe('useRoomNext in a room', () => {
  it('moves everyone on to the next title', () => {
    const { hook, together, given } = inRoom();

    hook.result.current.playNext?.();

    expect([together.watch.mock.calls, vi.mocked(given.alone).mock.calls]).toEqual([
      [['room-1', { itemId: NEXT, seq: 4 }]],
      [],
    ]);
  });

  it('moves everyone on to a title picked from what comes next', () => {
    const { hook, together } = inRoom();

    hook.result.current.playItem(ItemId.parse('m7'));

    expect(together.watch.mock.calls).toEqual([['room-1', { itemId: 'm7', seq: 4 }]]);
  });

  it('follows the room to the title it moved on to', () => {
    const { hear, given } = inRoom();
    const moved = heldRoom({ itemId: NEXT, phase: 'starting', seq: 5 });

    hear(moved);

    expect(given.follow).toHaveBeenCalledWith(moved);
  });

  it('follows the room once however often the room on its new title is heard', () => {
    const { hear, given } = inRoom();

    hear(heldRoom({ itemId: NEXT, phase: 'starting', seq: 5 }));
    hear(heldRoom({ itemId: NEXT, phase: 'playing', seq: 6 }), 'other');

    expect(given.follow).toHaveBeenCalledTimes(1);
  });

  it('stays while the room plays its title', () => {
    const { hear, given } = inRoom();

    hear(heldRoom({ phase: 'playing', seq: 5 }), 'play');

    expect(given.follow).not.toHaveBeenCalled();
  });

  it('pauses the room where it is when the countdown is turned down', () => {
    const { hook, commands } = inRoom();

    hook.result.current.notNow();

    expect(commands).toEqual([{ type: 'pause', seq: 4, positionMs: 0 }]);
  });

  it('calls off the countdown when the room changes what it plays', () => {
    const { hook, hear } = inRoom();
    const before = hook.result.current.calledOff;

    hear(heldRoom({ phase: 'playing', seq: 5 }), 'play');

    expect(hook.result.current.calledOff).not.toBe(before);
  });

  it('keeps the countdown when someone joins', () => {
    const { hook, hear } = inRoom();
    const before = hook.result.current.calledOff;

    hear(heldRoom({ seq: 5 }), 'join');

    expect(hook.result.current.calledOff).toBe(before);
  });
});
