import { ItemId } from '@kromatv/client/media';
import { RoomId } from '@kromatv/client/together';
import { describe, expect, it } from 'vitest';
import { playerHere } from './player-here';

const DUNE = { item: { id: ItemId.parse('it1') } };

describe('playerHere', () => {
  it('goes on alone from where the television is', () => {
    expect(playerHere(DUNE, 61_400)).toBe('/player/it1?start=61');
  });

  it('goes on in the room the television plays in, where the others are', () => {
    const together = { ...DUNE, roomId: RoomId.parse('room-1') };

    expect(playerHere(together, 61_400)).toBe('/player/it1?room=room-1');
  });
});
