import { KromaApiError } from '@kromatv/client';
import { UserId } from '@kromatv/client/accounts';
import { ItemId } from '@kromatv/client/media';
import { Room, RoomId, RoomKey } from '@kromatv/client/together';
import { describe, expect, it, vi } from 'vitest';
import {
  enterByLink,
  enterRoom,
  isWatching,
  roomJoined,
  roomLinkPath,
  roomWatched,
} from './room-entry';

const ROOM = RoomId.parse('room-1');
const ANA = UserId.parse('u-ana');
const BEN = UserId.parse('u-ben');
const DUNE = ItemId.parse('item-dune');

function room(over: Partial<Room> = {}): Room {
  return Room.parse({
    id: 'room-1',
    itemId: 'item-dune',
    phase: 'paused',
    anchor: { positionMs: 0, atServerMs: 0 },
    seq: 4,
    members: [{ userId: 'u-ana', name: 'Ana', state: 'watching' }],
    ...over,
  });
}

function server(read: () => Promise<Room>, join: () => Promise<Room> = read) {
  return { room: vi.fn(read), join: vi.fn(join) };
}

const gone = () => Promise.reject(new KromaApiError(404, 'room not found'));

describe('isWatching', () => {
  it('finds a member among the people watching', () => {
    expect(isWatching(room(), ANA)).toBe(true);
  });

  it('does not find someone who is not watching', () => {
    expect(isWatching(room(), BEN)).toBe(false);
  });

  it('finds nobody for a viewer who is not signed in', () => {
    expect(isWatching(room(), null)).toBe(false);
  });
});

describe('enterRoom', () => {
  it('opens the room as it is for someone already watching', async () => {
    const together = server(async () => room());

    const entered = await enterRoom(together, ROOM, ANA);

    expect(entered).toEqual(room());
    expect(together.join).not.toHaveBeenCalled();
  });

  it('joins the room for someone who was only invited', async () => {
    const joined = room({ seq: 5 });
    const together = server(
      async () => room(),
      async () => joined,
    );

    const entered = await enterRoom(together, ROOM, BEN);

    expect(entered).toBe(joined);
    expect(together.join).toHaveBeenCalledWith(ROOM);
  });

  it('reads the room the link names', async () => {
    const together = server(async () => room());

    await enterRoom(together, ROOM, ANA);

    expect(together.room).toHaveBeenCalledWith(ROOM);
  });

  it('finds nothing when the server no longer knows the room', async () => {
    const together = server(gone);

    const entered = await enterRoom(together, ROOM, ANA);

    expect(entered).toBeNull();
    expect(together.join).not.toHaveBeenCalled();
  });

  it('finds nothing when the room has ended', async () => {
    const together = server(async () => room({ phase: 'ended' }));

    const entered = await enterRoom(together, ROOM, ANA);

    expect(entered).toBeNull();
    expect(together.join).not.toHaveBeenCalled();
  });

  it('finds nothing when the server refuses to let the viewer in', async () => {
    const together = server(async () => room(), gone);

    expect(await enterRoom(together, ROOM, BEN)).toBeNull();
  });

  it('finds nothing when the room ends as the viewer joins', async () => {
    const together = server(
      async () => room(),
      async () => room({ phase: 'ended' }),
    );

    expect(await enterRoom(together, ROOM, BEN)).toBeNull();
  });

  it('lets any other failure through', async () => {
    const down = new KromaApiError(500, 'down');
    const together = server(() => Promise.reject(down));

    await expect(enterRoom(together, ROOM, ANA)).rejects.toBe(down);
  });

  it('lets a failure that is not the server through', async () => {
    const offline = new TypeError('Failed to fetch');
    const together = server(() => Promise.reject(offline));

    await expect(enterRoom(together, ROOM, ANA)).rejects.toBe(offline);
  });
});

describe('enterByLink', () => {
  const key = RoomKey.parse('k-1');

  it('joins with the key of the link when nobody invited the viewer', async () => {
    const joined = room({ seq: 5 });
    const together = server(gone, async () => joined);

    const entered = await enterByLink(together, { roomId: ROOM, key }, BEN);

    expect(entered).toBe(joined);
    expect(together.join).toHaveBeenCalledExactlyOnceWith(ROOM, key);
  });

  it('leaves the key alone when the viewer already watches', async () => {
    const together = server(async () => room());

    await enterByLink(together, { roomId: ROOM, key }, ANA);

    expect(together.join).not.toHaveBeenCalled();
  });

  it('finds nothing without a key, nor with one that opens nothing', async () => {
    const together = server(gone);

    expect(await enterByLink(together, { roomId: ROOM }, BEN)).toBeNull();
    expect(await enterByLink(together, { roomId: ROOM, key }, BEN)).toBeNull();
  });
});

describe('roomLinkPath', () => {
  it('names the room and carries its key', () => {
    expect(roomLinkPath(ROOM, RoomKey.parse('k-1'))).toBe('/together/room-1?key=k-1');
  });
});

describe('roomJoined', () => {
  it('gives the room to someone who watches in it, whatever it plays', async () => {
    const together = server(async () => room({ itemId: ItemId.parse('item-other') }));

    expect((await roomJoined(together, ROOM, ANA))?.itemId).toBe('item-other');
  });

  it('gives nothing to someone who does not', async () => {
    const together = server(async () => room());

    expect(await roomJoined(together, ROOM, BEN)).toBeNull();
  });

  it('gives nothing once the room is gone', async () => {
    expect(await roomJoined(server(gone), ROOM, ANA)).toBeNull();
  });
});

describe('roomWatched', () => {
  it('gives the room its member opens on the title it plays', async () => {
    const together = server(async () => room());

    const watched = await roomWatched(together, ROOM, { itemId: DUNE, viewer: ANA });

    expect(watched).toEqual(room());
    expect(together.room).toHaveBeenCalledWith(ROOM);
  });

  it('gives nothing on another title', async () => {
    const together = server(async () => room());
    const other = ItemId.parse('item-other');

    expect(await roomWatched(together, ROOM, { itemId: other, viewer: ANA })).toBeNull();
  });

  it('gives nothing to someone who does not watch in it', async () => {
    const together = server(async () => room());

    expect(await roomWatched(together, ROOM, { itemId: DUNE, viewer: BEN })).toBeNull();
  });

  it('gives nothing once the room is gone', async () => {
    const together = server(gone);

    expect(await roomWatched(together, ROOM, { itemId: DUNE, viewer: ANA })).toBeNull();
  });

  it('gives nothing once the room has ended', async () => {
    const together = server(async () => room({ phase: 'ended' }));

    expect(await roomWatched(together, ROOM, { itemId: DUNE, viewer: ANA })).toBeNull();
  });
});
