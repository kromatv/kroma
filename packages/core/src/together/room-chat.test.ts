import { type Reaction, Room, RoomChange, RoomId, Watcher } from '@kromatv/client/together';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROOM_CHAT_KEPT, RoomChat, type RoomSaid } from './room-chat';

const ANA = Watcher.parse({ userId: 'u-ana', name: 'Ana' });
const BEN = Watcher.parse({ userId: 'u-ben', name: 'Ben' });

const ROOM = RoomId.parse('room-1');

const reaction = (by: Watcher, said: Reaction = 'heart'): RoomSaid => ({
  type: 'together.reaction',
  roomId: ROOM,
  by,
  reaction: said,
});

const message = (by: Watcher, text: string, atMs = 5): RoomSaid => ({
  type: 'together.message',
  roomId: ROOM,
  by,
  text,
  atMs,
});

const heldAt = (seq: number, positionMs = 61_000) =>
  Room.parse({
    id: ROOM,
    itemId: 'film-1',
    phase: 'paused',
    anchor: { positionMs, atServerMs: 0 },
    seq,
    members: [],
  });

const change = (kind: string, by: Watcher = ANA) => RoomChange.parse({ by, kind });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1000);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('RoomChat', () => {
  it('starts with nothing said and nothing unread', () => {
    const chat = new RoomChat();

    expect(chat.snapshot()).toEqual({ entries: [], unread: 0, takenOver: 0 });
  });

  it('keeps every message it hears, oldest first, each with its own id', () => {
    const chat = new RoomChat();

    chat.heard(message(ANA, 'Popcorn?', 5));
    chat.heard(message(BEN, 'Yes', 9));

    expect(chat.snapshot().entries).toEqual([
      { kind: 'message', id: 1, by: ANA, text: 'Popcorn?', atMs: 5 },
      { kind: 'message', id: 2, by: BEN, text: 'Yes', atMs: 9 },
    ]);
  });

  it('keeps a message this person said after the ones it heard', () => {
    const chat = new RoomChat();
    chat.heard(message(ANA, 'Popcorn?'));

    chat.keep({ by: BEN, text: 'Yes', atMs: 9 });

    expect(chat.snapshot().entries.map(({ id, kind }) => [id, kind])).toEqual([
      [1, 'message'],
      [2, 'message'],
    ]);
  });

  it('keeps each reaction it hears with who sent it and when it came', () => {
    const chat = new RoomChat();

    chat.heard(reaction(ANA, 'fire'));

    expect(chat.snapshot().entries).toEqual([
      { kind: 'reaction', id: 1, by: ANA, reaction: 'fire', atMs: 1000 },
    ]);
  });

  it('takes the same reaction sent again as a new one', () => {
    const chat = new RoomChat();
    chat.heard(reaction(ANA));

    chat.heard(reaction(ANA));

    expect(chat.snapshot().entries.map(({ id }) => id)).toEqual([1, 2]);
  });

  it('keeps what someone did to the room, and where the room stood after it', () => {
    const chat = new RoomChat();

    chat.moved(heldAt(5, 61_000), change('seek'));

    expect(chat.snapshot().entries).toEqual([
      { kind: 'change', id: 1, by: ANA, move: 'seek', positionMs: 61_000, atMs: 1000 },
    ]);
  });

  it.each(['play', 'pause', 'join', 'leave'])('keeps a %s in the history', (kind) => {
    const chat = new RoomChat();

    chat.moved(heldAt(5), change(kind));

    expect(chat.snapshot().entries.map((entry) => entry.kind)).toEqual(['change']);
  });

  it.each(['stall', 'catchUp', 'other'])(
    'keeps no %s, which only holds the room a moment',
    (kind) => {
      const chat = new RoomChat();

      chat.moved(heldAt(5), change(kind));

      expect(chat.snapshot().entries).toEqual([]);
    },
  );

  it('keeps nothing of a room heard without a change', () => {
    const chat = new RoomChat();

    chat.moved(heldAt(5), null);

    expect(chat.snapshot().entries).toEqual([]);
  });

  it('keeps one change once, however often the same room is heard', () => {
    const chat = new RoomChat();
    chat.moved(heldAt(5), change('pause'));

    chat.moved(heldAt(5), change('pause'));

    expect(chat.snapshot().entries).toHaveLength(1);
  });

  it('keeps no change older than one it kept', () => {
    const chat = new RoomChat();
    chat.moved(heldAt(6), change('play'));

    chat.moved(heldAt(5), change('pause'));

    expect(chat.snapshot().entries.map((entry) => entry.kind === 'change' && entry.move)).toEqual([
      'play',
    ]);
  });

  it(`keeps the newest ${ROOM_CHAT_KEPT} things said, dropping the oldest`, () => {
    const chat = new RoomChat();

    for (let said = 0; said <= ROOM_CHAT_KEPT; said += 1) {
      chat.heard(reaction(ANA));
    }

    const ids = chat.snapshot().entries.map(({ id }) => id);
    expect([ids.length, ids[0], ids.at(-1)]).toEqual([ROOM_CHAT_KEPT, 2, ROOM_CHAT_KEPT + 1]);
  });

  it('counts the messages it hears from the others as unread', () => {
    const chat = new RoomChat();

    chat.heard(message(ANA, 'Popcorn?'));
    chat.heard(message(BEN, 'Yes'));

    expect(chat.snapshot().unread).toBe(2);
  });

  it('counts neither a message this person said nor a reaction nor a change as unread', () => {
    const chat = new RoomChat();

    chat.keep({ by: BEN, text: 'Yes', atMs: 9 });
    chat.heard(reaction(ANA));
    chat.moved(heldAt(5), change('pause'));

    expect(chat.snapshot().unread).toBe(0);
  });

  it('has nothing unread once read, and keeps what was said', () => {
    const chat = new RoomChat();
    chat.heard(message(ANA, 'Popcorn?'));

    chat.read();

    expect(chat.snapshot()).toMatchObject({ unread: 0, entries: [{ text: 'Popcorn?' }] });
  });

  it('tells nobody when read with nothing unread', () => {
    const chat = new RoomChat();
    const told = vi.fn();
    chat.subscribe(told);

    chat.read();

    expect(told).not.toHaveBeenCalled();
  });

  it('tells its watchers of each thing said', () => {
    const chat = new RoomChat();
    const told = vi.fn();
    chat.subscribe(told);

    chat.heard(message(ANA, 'Popcorn?'));
    chat.heard(reaction(BEN));
    chat.moved(heldAt(5), change('pause'));

    expect(told).toHaveBeenCalledTimes(3);
  });

  it('stops telling a watcher that went away', () => {
    const chat = new RoomChat();
    const told = vi.fn();
    chat.subscribe(told)();

    chat.heard(reaction(ANA));

    expect(told).not.toHaveBeenCalled();
  });

  it('forgets everything once cleared, and tells its watchers', () => {
    const chat = new RoomChat();
    chat.heard(message(ANA, 'Popcorn?'));
    chat.heard(reaction(BEN));
    const told = vi.fn();
    chat.subscribe(told);

    chat.clear();

    expect([chat.snapshot(), told.mock.calls.length]).toEqual([
      { entries: [], unread: 0, takenOver: 0 },
      1,
    ]);
  });

  it('tells nobody when cleared with nothing said', () => {
    const chat = new RoomChat();
    const told = vi.fn();
    chat.subscribe(told);

    chat.clear();

    expect(told).not.toHaveBeenCalled();
  });

  it('numbers what is said after a clear on from the last one', () => {
    const chat = new RoomChat();
    chat.heard(message(ANA, 'Popcorn?'));
    chat.clear();

    chat.heard(message(BEN, 'Yes'));

    expect(chat.snapshot().entries.map(({ id }) => id)).toEqual([2]);
  });

  it('keeps a change again once cleared, as a room started over', () => {
    const chat = new RoomChat();
    chat.moved(heldAt(5), change('pause'));
    chat.clear();

    chat.moved(heldAt(5), change('pause'));

    expect(chat.snapshot().entries).toHaveLength(1);
  });
});
