import { ServerEvent } from '@kromatv/client/events';
import { ItemId } from '@kromatv/client/media';
import { fakeClient } from '@kromatv/client/test';
import { type Room, RoomId } from '@kromatv/client/together';
import { heldRoom } from '@kromatv/core/test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createEventTap } from '#tv/shared/events/event-tap';
import { movie } from '#tv/shared/playback/engine.fixture';
import { followRooms } from '#tv/shared/together/follow-rooms';

const SOON_MS = 600;
const INVITED = ServerEvent.parse({ type: 'notification.created', id: 'n1', unread: 1 });
const ROOM = heldRoom();
const LOST = heldRoom({ id: RoomId.parse('room-2'), itemId: ItemId.parse('gone') });

const settled = () => vi.advanceTimersByTimeAsync(0);

function television(rooms: () => Promise<Room[]>) {
  const tap = createEventTap();
  const asked = vi.fn(rooms);
  const client = fakeClient({
    media: {
      item: async (id) => {
        if (id === 'gone') {
          throw new Error('no such title');
        }
        return movie(id);
      },
    },
    together: { rooms: asked },
  });
  const told: string[][] = [];
  const stop = followRooms(client, tap, (now) => {
    told.push(now.map(({ room, item }) => `${room.id} on ${item.id}`));
  });
  return { tap, asked, told, stop };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('followRooms', () => {
  it('tells the rooms and their titles each time the socket opens', async () => {
    const { tap, told } = television(async () => [ROOM]);

    tap.opened();
    await settled();
    tap.opened();
    await settled();

    expect(told).toEqual([['room-1 on m1'], ['room-1 on m1']]);
  });

  it('leaves out a room whose title cannot be read', async () => {
    const { tap, told } = television(async () => [LOST, ROOM]);

    tap.opened();
    await settled();

    expect(told).toEqual([['room-1 on m1']]);
  });

  it('reads once for the news that arrives together', async () => {
    const { tap, asked } = television(async () => [ROOM]);

    tap.heard(INVITED);
    tap.heard(INVITED);
    await vi.advanceTimersByTimeAsync(SOON_MS);

    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('does not read again for what has nothing to do with a room', async () => {
    const { tap, asked } = television(async () => [ROOM]);

    tap.heard(ServerEvent.parse({ type: 'notification.updated', id: 'n1' }));
    await vi.advanceTimersByTimeAsync(SOON_MS);

    expect(asked).not.toHaveBeenCalled();
  });

  it('keeps what it told when the server does not answer', async () => {
    const { tap, told } = television(async () => {
      throw new Error('the server is away');
    });

    tap.opened();
    await settled();

    expect(told).toEqual([]);
  });

  it('forgets an answer that a later one overtook', async () => {
    const answers: ((rooms: Room[]) => void)[] = [];
    const { tap, told } = television(() => new Promise<Room[]>((resolve) => answers.push(resolve)));

    tap.opened();
    tap.opened();
    answers[1]?.([]);
    answers[0]?.([ROOM]);
    await settled();

    expect(told).toEqual([[]]);
  });

  it('says nothing more once stopped', async () => {
    const { tap, asked, told, stop } = television(async () => [ROOM]);

    tap.opened();
    tap.heard(INVITED);
    stop();
    tap.opened();
    await vi.advanceTimersByTimeAsync(SOON_MS);

    expect(asked).toHaveBeenCalledTimes(1);
    expect(told).toEqual([]);
  });
});
