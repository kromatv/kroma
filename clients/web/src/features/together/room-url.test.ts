import { KromaApiError } from '@kromatv/client';
import { UserId } from '@kromatv/client/accounts';
import { ItemId } from '@kromatv/client/media';
import { Room, RoomId, RoomKey } from '@kromatv/client/together';
import { isRedirect } from '@tanstack/react-router';
import { describe, expect, it, vi } from 'vitest';
import {
  openInvitation,
  playerKey,
  roomToWatch,
  validateLinkSearch,
  validateRoomSearch,
} from '#web/features/together/room-url';

const ROOM = RoomId.parse('room-1');
const ANA = UserId.parse('u-ana');
const BEN = UserId.parse('u-ben');
const DUNE = ItemId.parse('item-dune');

const held = (phase: Room['phase'] = 'paused') =>
  Room.parse({
    id: 'room-1',
    itemId: 'item-dune',
    phase,
    anchor: { positionMs: 0, atServerMs: 0 },
    seq: 4,
    members: [{ userId: 'u-ana', name: 'Ana', state: 'watching' }],
  });

const gone = () => Promise.reject(new KromaApiError(404, 'room not found'));

function server(read: () => Promise<Room> = async () => held()) {
  return { room: vi.fn(read), join: vi.fn(async () => held()) };
}

async function redirectOf(go: () => Promise<unknown>) {
  try {
    await go();
  } catch (thrown) {
    return isRedirect(thrown) ? thrown.options : thrown;
  }
  return null;
}

describe('validateRoomSearch', () => {
  it('keeps the room the player plays in', () => {
    expect(validateRoomSearch({ room: 'room-1' })).toStrictEqual({ room: ROOM });
  });

  it('leaves the room out when there is none', () => {
    expect(validateRoomSearch({})).toStrictEqual({});
  });

  it.each([[''], [7], [null], [{}], [['room-1']]])(
    'drops a room that is not a room id: %j',
    (room) => {
      expect(validateRoomSearch({ room })).toStrictEqual({});
    },
  );

  it('drops what it does not know', () => {
    expect(validateRoomSearch({ room: 'room-1', t: 30 })).toStrictEqual({ room: ROOM });
  });
});

describe('validateLinkSearch', () => {
  it('keeps the key the link carries', () => {
    expect(validateLinkSearch({ key: 'k-1' })).toStrictEqual({ key: 'k-1' });
  });

  it('drops what is no key', () => {
    expect(validateLinkSearch({ key: ['k-1'], room: 'room-1' })).toEqual({});
  });
});

describe('playerKey', () => {
  it('draws a player alone under its title', () => {
    expect(playerKey(DUNE, null)).toBe('item-dune');
  });

  it('draws a player in a room under its title and its room', () => {
    expect(playerKey(DUNE, held())).toBe('item-dune:room-1');
  });
});

describe('openInvitation', () => {
  it('opens the player for someone nobody invited, by the key of the link', async () => {
    const together = server(gone);
    const key = RoomKey.parse('k-1');

    const sent = await redirectOf(() => openInvitation(together, { roomId: ROOM, key }, BEN));

    expect(sent).toMatchObject({ to: '/watch/$id', search: { room: ROOM } });
    expect(together.join).toHaveBeenCalledExactlyOnceWith(ROOM, key);
  });

  it('opens the player in the room for someone already watching, in place of the link', async () => {
    const together = server();

    const sent = await redirectOf(() => openInvitation(together, { roomId: ROOM }, ANA));

    expect(sent).toMatchObject({
      to: '/watch/$id',
      params: { id: DUNE },
      search: { room: ROOM },
      replace: true,
    });
    expect(together.join).not.toHaveBeenCalled();
  });

  it('joins the room before opening the player for someone invited', async () => {
    const together = server();

    const sent = await redirectOf(() => openInvitation(together, { roomId: ROOM }, BEN));

    expect(sent).toMatchObject({ to: '/watch/$id', search: { room: ROOM } });
    expect(together.join).toHaveBeenCalledWith(ROOM);
  });

  it('stays on the link when the room is gone', async () => {
    const together = server(gone);

    const sent = await redirectOf(() => openInvitation(together, { roomId: ROOM }, ANA));

    expect(sent).toBeNull();
  });

  it('stays on the link when the room has ended', async () => {
    const together = server(async () => held('ended'));

    const sent = await redirectOf(() => openInvitation(together, { roomId: ROOM }, ANA));

    expect(sent).toBeNull();
  });
});

describe('roomToWatch', () => {
  it('opens the player alone without a room', async () => {
    const together = server();

    const room = await roomToWatch(together, undefined, { itemId: DUNE, viewer: ANA });

    expect(room).toBeNull();
    expect(together.room).not.toHaveBeenCalled();
  });

  it('opens the player in the room its member watches this title in', async () => {
    const together = server();

    const room = await roomToWatch(together, ROOM, { itemId: DUNE, viewer: ANA });

    expect(room).toEqual(held());
  });

  it('sends someone who does not watch in the room to its invitation, in place of the player', async () => {
    const together = server();

    const sent = await redirectOf(() => roomToWatch(together, ROOM, { itemId: DUNE, viewer: BEN }));

    expect(sent).toMatchObject({
      to: '/together/$roomId',
      params: { roomId: ROOM },
      replace: true,
    });
  });

  it('sends a room that is gone to its invitation', async () => {
    const together = server(gone);

    const sent = await redirectOf(() => roomToWatch(together, ROOM, { itemId: DUNE, viewer: ANA }));

    expect(sent).toMatchObject({ to: '/together/$roomId', params: { roomId: ROOM } });
  });
});
