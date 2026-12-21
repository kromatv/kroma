import { Room } from '@kromatv/client/together';
import { describe, expect, it, vi } from 'vitest';
import { followRoom, openRoom, watchInRoom } from './room-navigation';

const ROOM = Room.parse({
  id: 'room-1',
  itemId: 'm1',
  phase: 'playing',
  anchor: { positionMs: 0, atServerMs: 0 },
  seq: 1,
  members: [],
});

const navigator = () => ({ navigate: vi.fn(() => Promise.resolve()) });

describe('the way to a room', () => {
  it('opens a room through its invitation link', () => {
    const router = navigator();

    openRoom(router, ROOM);

    expect(router.navigate).toHaveBeenCalledWith({
      to: '/together/$roomId',
      params: { roomId: 'room-1' },
    });
  });

  it('opens the player of the room the viewer watches in', () => {
    const router = navigator();

    watchInRoom(router, ROOM);

    expect(router.navigate).toHaveBeenCalledWith({
      to: '/watch/$id',
      params: { id: 'm1' },
      search: { room: 'room-1' },
    });
  });

  it('takes the player over to the title the room moved on to, in its place', () => {
    const router = navigator();

    followRoom(router, ROOM);

    expect(router.navigate).toHaveBeenCalledWith({
      to: '/watch/$id',
      params: { id: 'm1' },
      search: { room: 'room-1' },
      replace: true,
    });
  });
});
