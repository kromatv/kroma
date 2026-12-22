// @vitest-environment jsdom
import { heldRoom } from '@kromatv/core/test';
import { ItemId, type MediaItem } from '@kromatv/client/media';
import type { RoomSession } from '@kromatv/core';
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type PlayerRoom, PlayerRoomContext } from '#mobile/player/room/player-room';
import { playerRoom } from '#mobile/player/room/room.fixture';

const router = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock('expo-router', () => ({ useRouter: () => router }));

const { usePlayerNext } = await import('#mobile/player/room/use-player-next.hook');

const ANA = { userId: 'u-ana', name: 'Ana' };
const ITEM = { id: ItemId.parse('m1') };
const NEXT: Pick<MediaItem, 'id'> = { id: ItemId.parse('m2') };

const running: RoomSession[] = [];

function inside(room: PlayerRoom | null) {
  return ({ children }: { children?: ReactNode }) => (
    <PlayerRoomContext value={room}>{children}</PlayerRoomContext>
  );
}

function opened(room: PlayerRoom | null) {
  const alone = vi.fn();
  const hook = renderHook(() => usePlayerNext({ item: ITEM, next: NEXT, alone }), {
    wrapper: inside(room),
  });
  return { hook, alone };
}

function inRoom() {
  const room = playerRoom();
  running.push(room.session);
  return { ...room, ...opened(room.room) };
}

beforeEach(() => {
  vi.useFakeTimers();
  router.replace.mockClear();
});

afterEach(() => {
  for (const session of running.splice(0)) {
    session.stop();
  }
});

describe('usePlayerNext', () => {
  it('opens the next title alone outside a room', () => {
    const { hook, alone } = opened(null);

    hook.result.current.playNext?.();

    expect(alone).toHaveBeenCalledWith('m2');
  });

  it('moves the room on to the next title', () => {
    const { hook, together, alone } = inRoom();

    hook.result.current.playNext?.();

    expect([together.watch.mock.calls, alone.mock.calls]).toEqual([
      [['room-1', { itemId: 'm2', seq: 4 }]],
      [],
    ]);
  });

  it('puts the player of the title the room moved on to in place of this one', () => {
    const { send } = inRoom();
    const moved = heldRoom({ itemId: ItemId.parse('m2'), phase: 'starting', seq: 5 });

    act(() => {
      send({ type: 'together.room', room: moved, change: { by: ANA, kind: 'watch' } });
    });

    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/player/[id]',
      params: { id: 'm2', room: 'room-1' },
    });
  });
});
