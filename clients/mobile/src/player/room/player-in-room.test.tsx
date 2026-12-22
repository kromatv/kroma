// @vitest-environment jsdom
import { useRoomPanel } from '@kromatv/app';
import { heldRoom } from '@kromatv/core/test';
import type { Room } from '@kromatv/client/together';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayerRoom } from '#mobile/player/room/player-room';

const account = vi.hoisted((): { user: { id: string } | null } => ({ user: { id: 'u-max' } }));

const played = vi.hoisted((): { viewers: (string | null)[]; room: PlayerRoom | null } => ({
  viewers: [],
  room: null,
}));

vi.mock('#mobile/lib/session', () => ({ useSession: () => account }));

vi.mock('#mobile/player/room/use-room-player.hook', () => ({
  useRoomPlayer: (_room: Room, viewer: string | null) => {
    played.viewers.push(viewer);
    return played.room;
  },
}));

const { PlayerInRoom } = await import('#mobile/player/room/player-in-room.component');
const { usePlayerRoom } = await import('#mobile/player/room/player-room');
const { EngineRoomPlayer } = await import('#mobile/player/room/engine-room-player');

const inRoom = ({ children }: { children: ReactNode }) => (
  <PlayerInRoom room={heldRoom()}>{children}</PlayerInRoom>
);

beforeEach(() => {
  account.user = { id: 'u-max' };
  played.viewers = [];
  played.room = { player: new EngineRoomPlayer(), session: null, call: null, see: vi.fn() };
});

describe('a phone player in a room', () => {
  it('hands the player inside it the room it plays in', () => {
    const { result } = renderHook(() => usePlayerRoom(), { wrapper: inRoom });

    expect(result.current).toBe(played.room);
  });

  it('plays the room for the signed-in viewer', () => {
    renderHook(() => usePlayerRoom(), { wrapper: inRoom });

    expect(played.viewers.at(-1)).toBe('u-max');
  });

  it('plays it for no one while no one is signed in', () => {
    account.user = null;

    renderHook(() => usePlayerRoom(), { wrapper: inRoom });

    expect(played.viewers.at(-1)).toBeNull();
  });

  it('starts with the room panel shut', () => {
    const { result } = renderHook(() => useRoomPanel(), { wrapper: inRoom });

    expect(result.current.open).toBe(false);
  });
});
