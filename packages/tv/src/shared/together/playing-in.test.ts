import { UserId } from '@kromatv/client/accounts';
import { fakeClient } from '@kromatv/client/test';
import { type Room, RoomId } from '@kromatv/client/together';
import { heldRoom } from '@kromatv/core/test';
import { describe, expect, it } from 'vitest';
import { movie } from '#tv/shared/playback/engine.fixture';
import { playingIn, playingOnceIn } from '#tv/shared/together/playing-in';

const ANA = UserId.parse('u-ana');
const ROOM = RoomId.parse('room-1');

const clientIn = (room: Room) =>
  fakeClient({
    media: { item: async (id) => movie(id) },
    together: { room: async () => room },
  });

describe('playingIn', () => {
  it('is the title the room is on, and the room', async () => {
    const room = heldRoom();

    const playing = await playingIn(clientIn(room), room);

    expect(playing.item.id).toBe('m1');
    expect(playing.room).toBe(room);
  });
});

describe('playingOnceIn', () => {
  it('is the title of the room the viewer is let into', async () => {
    const playing = await playingOnceIn(clientIn(heldRoom()), ROOM, ANA);

    expect(playing?.item.id).toBe('m1');
    expect(playing?.room?.id).toBe('room-1');
  });

  it('is nothing once the room is over', async () => {
    const over = heldRoom({ phase: 'ended' });

    expect(await playingOnceIn(clientIn(over), ROOM, ANA)).toBeNull();
  });
});
