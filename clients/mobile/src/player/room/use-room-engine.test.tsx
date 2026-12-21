// @vitest-environment jsdom
import type { RoomSession } from '@kromatv/core';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type PlayerRoom, PlayerRoomContext } from '#mobile/player/room/player-room';
import { playerRoom, stillEngine } from '#mobile/player/room/room.fixture';
import {
  type RoomEngineControls,
  useResumedAt,
  useRoomEngine,
} from '#mobile/player/room/use-room-engine.hook';

const running: RoomSession[] = [];

function inside(room: PlayerRoom | null) {
  return ({ children }: { children?: ReactNode }) => (
    <PlayerRoomContext value={room}>{children}</PlayerRoomContext>
  );
}

function inRoom(over: Partial<RoomEngineControls> = {}) {
  const opened = playerRoom();
  running.push(opened.session);
  const engine = stillEngine(over);
  const hook = renderHook(() => useRoomEngine(engine), { wrapper: inside(opened.room) });
  return { engine, hook, ...opened };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

describe('useRoomEngine', () => {
  it('hands the engine back as it is outside a room', () => {
    const engine = stillEngine();

    const { result } = renderHook(() => useRoomEngine(engine), { wrapper: inside(null) });

    expect(result.current).toBe(engine);
  });

  it('asks the room to play when the person presses play', () => {
    const { hook, commands, engine } = inRoom();

    hook.result.current.togglePlay();

    expect(commands).toEqual([{ type: 'play', seq: 4 }]);
    expect(engine.togglePlay).not.toHaveBeenCalled();
  });

  it('asks the room to seek where the person seeks, in milliseconds', () => {
    const { hook, commands } = inRoom();

    hook.result.current.seekTo(62.5);

    expect(commands).toEqual([{ type: 'seek', seq: 4, positionMs: 62_500 }]);
  });

  it('skips from where the native player is', () => {
    const { hook, commands } = inRoom();

    hook.result.current.skip(10);

    expect(commands).toEqual([{ type: 'seek', seq: 4, positionMs: 50_000 }]);
  });

  it('keeps the speed normal in a room', () => {
    const { hook, engine } = inRoom({ rate: 1.5 });

    hook.result.current.setRate(2);

    expect(hook.result.current.rate).toBe(1);
    expect(engine.setRate).not.toHaveBeenCalled();
  });

  it('hands the room the engine each time the player draws', () => {
    const { room } = inRoom();

    expect(room.player.positionMs()).toBe(40_000);
  });

  it('takes the engine back from the room once the player closes', () => {
    const { room, hook } = inRoom();

    hook.unmount();

    expect(room.player.positionMs()).toBe(0);
  });
});

describe('useResumedAt', () => {
  it('says where a player alone resumed', () => {
    const { result } = renderHook(() => useResumedAt(95), { wrapper: inside(null) });

    expect(result.current).toBe(95);
  });

  it('says nothing of a resume in a room', () => {
    const { room, session } = playerRoom();
    running.push(session);

    const { result } = renderHook(() => useResumedAt(95), { wrapper: inside(room) });

    expect(result.current).toBeUndefined();
  });
});
