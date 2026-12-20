import { type Reaction, RoomId, Watcher } from '@kromatv/client/together';
import { describe, expect, it, vi } from 'vitest';
import { RoomChat } from './room-chat';

const ANA = Watcher.parse({ userId: 'u-ana', name: 'Ana' });
const BEN = Watcher.parse({ userId: 'u-ben', name: 'Ben' });

const ROOM = RoomId.parse('room-1');

const reaction = (by: Watcher, said: Reaction = 'heart') => ({
  type: 'together.reaction' as const,
  roomId: ROOM,
  by,
  reaction: said,
});

const message = (by: Watcher, text: string, atMs = 5) => ({
  type: 'together.message' as const,
  roomId: ROOM,
  by,
  text,
  atMs,
});

describe('RoomChat', () => {
  it('starts with nothing said', () => {
    const chat = new RoomChat();

    expect(chat.snapshot()).toEqual({ messages: [], reaction: null });
  });

  it('keeps every message it hears, oldest first, each with its own id', () => {
    const chat = new RoomChat();

    chat.heard(message(ANA, 'Popcorn?', 5));
    chat.heard(message(BEN, 'Yes', 9));

    expect(chat.snapshot().messages).toEqual([
      { id: 1, by: ANA, text: 'Popcorn?', atMs: 5 },
      { id: 2, by: BEN, text: 'Yes', atMs: 9 },
    ]);
  });

  it('keeps a message this person said after the ones it heard', () => {
    const chat = new RoomChat();
    chat.heard(message(ANA, 'Popcorn?'));

    chat.keep({ by: BEN, text: 'Yes', atMs: 9 });

    expect(chat.snapshot().messages.map(({ id, text }) => [id, text])).toEqual([
      [1, 'Popcorn?'],
      [2, 'Yes'],
    ]);
  });

  it('holds the latest reaction it heard, with who sent it', () => {
    const chat = new RoomChat();
    chat.heard(reaction(ANA, 'heart'));

    chat.heard(reaction(BEN, 'fire'));

    expect(chat.snapshot().reaction).toEqual({ by: BEN, reaction: 'fire' });
  });

  it('takes the same reaction sent again as a new one', () => {
    const chat = new RoomChat();
    chat.heard(reaction(ANA));
    const first = chat.snapshot().reaction;

    chat.heard(reaction(ANA));

    expect(chat.snapshot().reaction).not.toBe(first);
  });

  it('keeps its messages when a reaction comes', () => {
    const chat = new RoomChat();
    chat.heard(message(ANA, 'Popcorn?'));

    chat.heard(reaction(BEN));

    expect(chat.snapshot().messages).toHaveLength(1);
  });

  it('tells its watchers of each thing said', () => {
    const chat = new RoomChat();
    const told = vi.fn();
    chat.subscribe(told);

    chat.heard(message(ANA, 'Popcorn?'));
    chat.heard(reaction(BEN));

    expect(told).toHaveBeenCalledTimes(2);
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
      { messages: [], reaction: null },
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

  it('numbers the messages after a clear on from the last one', () => {
    const chat = new RoomChat();
    chat.heard(message(ANA, 'Popcorn?'));
    chat.clear();

    chat.heard(message(BEN, 'Yes'));

    expect(chat.snapshot().messages.map(({ id }) => id)).toEqual([2]);
  });
});
