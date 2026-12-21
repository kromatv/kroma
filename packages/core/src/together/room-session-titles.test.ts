import { KromaApiError } from '@kromatv/client';
import { ItemId } from '@kromatv/client/media';
import type { RoomMember } from '@kromatv/client/together';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { joined, ME, pausedAt, playingAt, roomFrame } from './room-session.fixture';
import { onAnotherTitle, room, settle } from './together.fixture';

const ANA = { userId: 'u-ana', name: 'Ana' };
const NEXT = ItemId.parse('item-2');
const MOVED = { by: ANA, kind: 'watch' };

const movedOn = (members: RoomMember[] = [{ ...ME, state: 'loading' }]) =>
  onAnotherTitle(
    room({ phase: 'starting', anchor: { positionMs: 0, atServerMs: 0 }, seq: 4, members }),
  );

const messageFrame = () => ({
  type: 'together.message',
  roomId: 'room-1',
  by: ANA,
  text: 'Next one?',
  atMs: 5,
});

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('RoomSession moving the room on', () => {
  it('asks the room to move on to a title, based on the room it holds', () => {
    const { session, together } = joined();

    session.watch(NEXT);

    expect(together.watch.mock.calls).toEqual([['room-1', { itemId: 'item-2', seq: 3 }]]);
  });

  it('asks nothing once stopped', () => {
    const { session, together } = joined();
    session.stop();

    session.watch(NEXT);

    expect(together.watch).not.toHaveBeenCalled();
  });

  it('holds the room its move is answered with, with no change', async () => {
    const { session, together } = joined();
    together.watch.mockResolvedValueOnce(movedOn());

    session.watch(NEXT);
    await settle();

    expect(session.snapshot()).toEqual({ room: movedOn(), change: null, leftOut: null });
  });

  it('takes a 404 to a move as the room gone', async () => {
    const { session, together } = joined();
    together.watch.mockRejectedValueOnce(new KromaApiError(404, 'room not found'));

    session.watch(NEXT);
    await settle();

    expect(session.snapshot().room.phase).toBe('ended');
  });
});

describe('RoomSession in a room that moved on', () => {
  it('holds the room on the other title with the change that moved it', () => {
    const { session, send } = joined();

    send(roomFrame(movedOn(), MOVED));

    expect(session.snapshot()).toEqual({ room: movedOn(), change: MOVED, leftOut: null });
  });

  it('pauses the player of the title the room moved on from', async () => {
    const { player, send } = joined(playingAt(1));
    await settle();

    send(roomFrame(movedOn(), MOVED));
    await settle();

    expect(player.playing).toBe(false);
  });

  it('keeps the move in what was said', () => {
    const { session, send } = joined();

    send(roomFrame(movedOn(), MOVED));

    expect(session.chat.snapshot().entries).toEqual([
      { kind: 'change', id: 1, by: ANA, move: 'watch', positionMs: 0, atMs: 0 },
    ]);
  });
});

describe('RoomSession left out of a room that moved on', () => {
  it('ends, saying the room moved on to a title this person may not watch', () => {
    const { session, send } = joined();

    send(roomFrame(movedOn([]), MOVED));

    expect(session.snapshot()).toEqual({
      room: { ...movedOn([]), phase: 'ended' },
      change: MOVED,
      leftOut: 'nextTitle',
    });
  });

  it('leaves the player playing', async () => {
    const { player, send } = joined(playingAt(1));
    await settle();

    send(roomFrame(movedOn([]), MOVED));
    await settle();

    expect(player.playing).toBe(true);
  });

  it('forgets what was said', () => {
    const { session, send } = joined();
    send(messageFrame());

    send(roomFrame(movedOn([]), MOVED));

    expect(session.chat.snapshot().entries).toEqual([]);
  });

  it('stays for a change other than a move that leaves this person out of the room', () => {
    const { session, send } = joined();

    send(roomFrame(room({ seq: 4 }), { by: ANA, kind: 'pause' }));

    expect(session.snapshot().leftOut).toBeNull();
  });
});

describe('RoomSession carrying on from the session before it', () => {
  it('carries on what was said in the room', () => {
    const before = joined();
    before.send(messageFrame());
    before.session.stop();
    const { session } = joined();

    session.carryOn(before.session);

    expect(session.chat.snapshot()).toMatchObject({ entries: [{ text: 'Next one?' }], unread: 1 });
  });

  it('carries on the move that brought this player, which its banner names', () => {
    const before = joined();
    before.send(roomFrame(movedOn(), MOVED));
    before.session.stop();
    const { session, told } = joined(movedOn());

    session.carryOn(before.session);

    expect([session.snapshot().change, told.mock.calls.length]).toEqual([MOVED, 1]);
  });

  it('carries on the move onto the newer room it holds', () => {
    const before = joined();
    before.send(roomFrame(movedOn(), MOVED));
    before.session.stop();
    const newer = { ...movedOn(), seq: 6 };
    const { session } = joined(newer);

    session.carryOn(before.session);

    expect(session.snapshot()).toEqual({ room: newer, change: MOVED, leftOut: null });
  });

  it('keeps the move once when its frame is heard again', () => {
    const before = joined();
    before.send(roomFrame(movedOn(), MOVED));
    before.session.stop();
    const { session, send } = joined(movedOn());
    session.carryOn(before.session);

    send(roomFrame(movedOn(), MOVED));

    expect(session.chat.snapshot().entries).toHaveLength(1);
  });

  it('carries on no change but the move that brought this player', () => {
    const before = joined();
    before.send(roomFrame(pausedAt(3), { by: ANA, kind: 'pause' }));
    before.session.stop();
    const { session } = joined();

    session.carryOn(before.session);

    expect(session.snapshot().change).toBeNull();
  });

  it('keeps its own room over an older one the session before it held', () => {
    const before = joined();
    before.session.stop();
    const { session } = joined(movedOn());

    session.carryOn(before.session);

    expect(session.snapshot().room).toEqual(movedOn());
  });
});
