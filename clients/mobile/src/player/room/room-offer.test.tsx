// @vitest-environment jsdom
import { useRoomPanel } from '@kromatv/app';
import { film } from '@kromatv/app/test';
import { heldRoom } from '@kromatv/core/test';
import { renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PlayerRoomContext } from '#mobile/player/room/player-room';
import { EngineRoomPlayer } from '#mobile/player/room/engine-room-player';

const router = vi.hoisted(() => ({ replace: vi.fn() }));

vi.mock('expo-router', () => ({ useRouter: () => router }));

const { OfferRoom } = await import('#mobile/player/room/room-offer.component');

const ITEM = film('m1', 'Dune');
const ENGINE = { positionSec: () => 754.5 };

function alone({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <OfferRoom item={ITEM} engine={ENGINE}>
      {children}
    </OfferRoom>
  );
}

const IN_ROOM = { player: new EngineRoomPlayer(), session: null, call: null, see: vi.fn() };

function inRoom({ children }: Readonly<{ children: ReactNode }>) {
  return <PlayerRoomContext value={IN_ROOM}>{alone({ children })}</PlayerRoomContext>;
}

beforeEach(() => {
  router.replace.mockClear();
});

describe('OfferRoom', () => {
  it('offers the title playing alone from where the player is, in milliseconds', () => {
    const { result } = renderHook(() => useRoomPanel().offer, { wrapper: alone });

    expect(result.current?.item).toBe(ITEM);
    expect(result.current?.at()).toBe(754_500);
  });

  it("opens the room's player once the room starts", () => {
    const { result } = renderHook(() => useRoomPanel().offer, { wrapper: alone });

    result.current?.onStarted(heldRoom());

    expect(router.replace).toHaveBeenCalledWith({
      pathname: '/player/[id]',
      params: { id: heldRoom().itemId, room: heldRoom().id },
    });
  });

  it('offers nothing in a room, which keeps its own panel', () => {
    const { result } = renderHook(() => useRoomPanel().offer, { wrapper: inRoom });

    expect(result.current).toBeNull();
  });
});
