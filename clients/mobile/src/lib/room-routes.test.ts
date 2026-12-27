import { ItemId } from '@kromatv/client/media';
import { RoomId } from '@kromatv/client/together';
import { describe, expect, it } from 'vitest';
import { keyParam, playerInRoom, roomEntry, roomParam } from '#mobile/lib/room-routes';

const ROOM = RoomId.parse('room-1');

describe('the routes of a room', () => {
  it("opens the player on the room's title, in the room", () => {
    expect(playerInRoom({ id: ROOM, itemId: ItemId.parse('m1') })).toEqual({
      pathname: '/player/[id]',
      params: { id: 'm1', room: 'room-1' },
    });
  });

  it('opens an invitation on its room', () => {
    expect(roomEntry(ROOM)).toEqual({
      pathname: '/together/[roomId]',
      params: { roomId: 'room-1' },
    });
  });

  it.each([
    ['room-1', 'room-1'],
    [['room-1', 'room-2'], 'room-1'],
    [undefined, null],
    ['undefined', null],
    ['', null],
  ])('reads the room the param %j names as %j', (param, room) => {
    expect(roomParam(param)).toBe(room);
  });

  it.each([
    ['k-1', 'k-1'],
    [undefined, undefined],
    ['', undefined],
  ])('reads the key the param %j carries as %j', (param, key) => {
    expect(keyParam(param)).toBe(key);
  });
});
