import { KromaApiError } from '@kromatv/client';
import { Watcher } from '@kromatv/client/together';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RoomSession } from './room-session';
import { joined, ME, pausedAt, playingAt, roomFrame, socket } from './room-session.fixture';
import { room, settle } from './together.fixture';

const ANA = { userId: 'u-ana', name: 'Ana' };
const BEN = Watcher.parse({ userId: 'u-ben', name: 'Ben' });

const reactionFrame = (roomId = 'room-1') => ({
  type: 'together.reaction',
  roomId,
  by: ANA,
  reaction: 'heart',
});

const messageFrame = (roomId = 'room-1', text = 'Popcorn?') => ({
  type: 'together.message',
  roomId,
  by: ANA,
  text,
  atMs: 5,
});

const gone = () => new KromaApiError(404, 'room not found');

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(0);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('RoomSession hearing the room', () => {
  it('follows a frame for its room', async () => {
    const { player, send } = joined();

    send(roomFrame(playingAt(4)));
    await settle();

    expect(player.playing).toBe(true);
  });

  it.each([
    ['a frame for another room', roomFrame({ ...playingAt(4), id: 'room-2' })],
    ['a frame it cannot read', { type: 'together.room', room: { id: 'room-1', seq: 4 } }],
    ['a reaction', reactionFrame()],
    ['a message', messageFrame()],
  ])('changes neither the room nor the player for %s', async (_name, frame) => {
    const { session, player, told, send } = joined();

    send(frame);
    await settle();

    expect([player.playing, session.snapshot().room.seq, told.mock.calls]).toEqual([false, 3, []]);
  });

  it('holds the room and the change its frame came with', () => {
    const { session, send } = joined();
    const next = playingAt(4);

    send(roomFrame(next, { by: ANA, kind: 'play' }));

    expect(session.snapshot()).toEqual({
      room: next,
      change: { by: ANA, kind: 'play' },
      leftOut: null,
    });
  });

  it('holds no change for a frame that came without one', () => {
    const { session, send } = joined();

    send(roomFrame(playingAt(4)));

    expect(session.snapshot().change).toBeNull();
  });

  it('tells its watchers once for each room it takes', () => {
    const { told, send } = joined();

    send(roomFrame(playingAt(4)));

    expect(told).toHaveBeenCalledTimes(1);
  });

  it('keeps its room over an older one', () => {
    const { session, told, send } = joined(pausedAt(5));

    send(roomFrame(playingAt(4), { by: ANA, kind: 'play' }));

    expect([session.snapshot().room.seq, told.mock.calls]).toEqual([5, []]);
  });

  it('takes the change a frame brings for the room it already holds', () => {
    const { session, send } = joined();

    send(roomFrame(pausedAt(3), { by: ANA, kind: 'pause' }));

    expect(session.snapshot().change).toEqual({ by: ANA, kind: 'pause' });
  });

  it('keeps its room over the same room fetched again', async () => {
    const { told, open } = joined();

    open();
    await settle();

    expect(told).not.toHaveBeenCalled();
  });

  it('stops telling a watcher that went away', () => {
    const { session, send } = joined();
    const watcher = vi.fn();
    const unsubscribe = session.subscribe(watcher);

    unsubscribe();
    send(roomFrame(playingAt(4)));

    expect(watcher).not.toHaveBeenCalled();
  });
});

describe('RoomSession and the server', () => {
  it('fetches its room on every open of the socket', async () => {
    const { together, open } = joined();

    open();
    open();
    await settle();

    expect(together.room.mock.calls).toEqual([['room-1'], ['room-1']]);
  });

  it('hears an open that comes while it starts listening', async () => {
    const { together } = joined(pausedAt(3), socket({ openAtOnce: true }));

    await settle();

    expect(together.room).toHaveBeenCalledTimes(1);
  });

  it('follows the room it fetched, with no change', async () => {
    const { session, player, together, open } = joined();
    const next = playingAt(4);
    together.room.mockResolvedValueOnce(next);

    open();
    await settle();

    expect([player.playing, session.snapshot()]).toEqual([
      true,
      { room: next, change: null, leftOut: null },
    ]);
  });

  it.each([
    ['play', (session: RoomSession) => session.play(), { type: 'play', seq: 3 }],
    ['pause', (session: RoomSession) => session.pause(), { type: 'pause', seq: 3, positionMs: 0 }],
    [
      'seek',
      (session: RoomSession) => session.seek(5000),
      { type: 'seek', seq: 3, positionMs: 5000 },
    ],
  ])('sends the %s the person asks for to its room', (_name, act, command) => {
    const { session, together } = joined();

    act(session);

    expect(together.command.mock.calls).toEqual([['room-1', command]]);
  });

  it('holds the room a command is answered with, with no change', async () => {
    const { session, player, together } = joined();
    const next = playingAt(4);
    together.command.mockResolvedValueOnce(next);

    session.play();
    await settle();

    expect([player.playing, session.snapshot()]).toEqual([
      true,
      { room: next, change: null, leftOut: null },
    ]);
  });

  it('reports for its room, from the seat it took', async () => {
    const { together } = joined();

    await settle();

    const seat = together.sit.mock.calls[0]?.[1];
    expect(together.report.mock.calls).toEqual([['room-1', { state: 'loading', seq: 3, seat }]]);
  });

  it('keeps the player in step by the clock of the server', async () => {
    const { player } = joined(playingAt(1));
    await settle();
    player.skew(1000);

    await vi.advanceTimersByTimeAsync(1000);

    expect(player.rate).toBe(0.95);
  });

  it('reads the clock of the server again when back in the foreground', async () => {
    const { session, time } = joined();
    await vi.advanceTimersByTimeAsync(1000);

    session.foreground();
    await vi.advanceTimersByTimeAsync(1000);

    expect(time).toHaveBeenCalledTimes(16);
  });
});

describe('RoomSession passing on the person and the player', () => {
  it('previews on this screen alone', async () => {
    const { session, player, commands } = joined();

    session.preview(5000);
    await settle();

    expect([player.seeks, commands]).toEqual([[5000], []]);
  });

  it('goes back to the room when a preview is let go of', async () => {
    const { session, player } = joined();
    session.preview(5000);
    await settle();

    session.cancelPreview();
    await settle();

    expect(player.seeks).toEqual([5000, 0]);
  });

  it.each([
    ['ready', (session: RoomSession) => session.ready(), 'watching'],
    ['stalled', (session: RoomSession) => session.stalled(), 'stalled'],
    ['background', (session: RoomSession) => session.background(), 'away'],
  ])('reports the player being %s', async (_name, act, state) => {
    const { session, reports } = joined();

    act(session);
    await settle();

    expect(reports.at(-1)).toEqual({ state, seq: 3 });
  });

  it('reports watching again back in the foreground', async () => {
    const { session, reports } = joined();
    session.background();

    session.foreground();
    await settle();

    expect(reports.at(-1)).toEqual({ state: 'watching', seq: 3 });
  });
});

describe('RoomSession and what is said in the room', () => {
  it('keeps a message heard for its room', () => {
    const { session, send } = joined();

    send(messageFrame());

    expect(session.chat.snapshot().entries).toEqual([
      { kind: 'message', id: 1, by: ANA, text: 'Popcorn?', atMs: 5 },
    ]);
  });

  it('keeps a reaction heard for its room', () => {
    const { session, send } = joined();

    send(reactionFrame());

    expect(session.chat.snapshot().entries).toEqual([
      { kind: 'reaction', id: 1, by: ANA, reaction: 'heart', atMs: 0 },
    ]);
  });

  it('keeps what someone did to its room, as the frame that said it came', () => {
    const { session, send } = joined();

    send(roomFrame(pausedAt(4), { by: ANA, kind: 'pause' }));

    expect(session.chat.snapshot().entries).toEqual([
      { kind: 'change', id: 1, by: ANA, move: 'pause', positionMs: 0, atMs: 0 },
    ]);
  });

  it('keeps nothing of a change older than the room it holds', () => {
    const { session, send } = joined(pausedAt(6));

    send(roomFrame(pausedAt(5), { by: ANA, kind: 'pause' }));

    expect(session.chat.snapshot().entries).toEqual([]);
  });

  it('keeps nothing of a room fetched again, which names no change', async () => {
    const { session, open } = joined(pausedAt(3));

    open();
    await settle();

    expect(session.chat.snapshot().entries).toEqual([]);
  });

  it.each([
    ['a message', messageFrame('room-2')],
    ['a reaction', reactionFrame('room-2')],
  ])('keeps nothing of %s for another room', (_name, frame) => {
    const { session, send } = joined();

    send(frame);

    expect(session.chat.snapshot()).toEqual({ entries: [], unread: 0, takenOver: 0 });
  });

  it('tells the watchers of what is said', () => {
    const { session, send } = joined();
    const told = vi.fn();
    session.chat.subscribe(told);

    send(messageFrame());

    expect(told).toHaveBeenCalledTimes(1);
  });

  it('keeps what was said once stopped, for a player opening next in its room', () => {
    const { session, send } = joined();
    send(messageFrame());

    session.stop();

    expect(session.chat.snapshot().entries).toHaveLength(1);
  });

  it('forgets what was said once left', async () => {
    const { session, send } = joined();
    send(messageFrame());
    send(reactionFrame());

    await session.leave();

    expect(session.chat.snapshot()).toEqual({ entries: [], unread: 0, takenOver: 0 });
  });

  it('forgets what was said once the room ends', () => {
    const { session, send } = joined();
    send(messageFrame());

    send(roomFrame(room({ phase: 'ended', seq: 4 })));

    expect(session.chat.snapshot().entries).toEqual([]);
  });

  it('sends a reaction for its room', async () => {
    const { session, together } = joined();

    await session.react('fire');

    expect(together.react.mock.calls).toEqual([['room-1', 'fire']]);
  });

  it('keeps a reaction the viewer sends as theirs at once', () => {
    const { session } = joined(
      room({ phase: 'paused', seq: 3, members: [{ ...ME, state: 'watching' }] }),
    );

    void session.react('fire');

    expect(session.chat.snapshot().entries).toEqual([
      { kind: 'reaction', id: 1, by: ME, reaction: 'fire', atMs: 0 },
    ]);
  });

  it('keeps no reaction for a viewer the room does not hold', () => {
    const { session } = joined();

    void session.react('fire');

    expect(session.chat.snapshot().entries).toEqual([]);
  });

  it('rejects a reaction the server refused', async () => {
    const { session, together } = joined();
    together.react.mockRejectedValueOnce(gone());

    await expect(session.react('fire')).rejects.toBeInstanceOf(KromaApiError);
  });

  it('sends a message for its room, trimmed', async () => {
    const { session, together } = joined();

    await session.message('  Popcorn?  ', BEN);

    expect(together.message.mock.calls).toEqual([['room-1', 'Popcorn?']]);
  });

  it('keeps a message it sent as the sender said it, once the server took it', async () => {
    const { session } = joined();
    vi.setSystemTime(42);

    await session.message('  Popcorn?  ', BEN);

    expect(session.chat.snapshot().entries).toEqual([
      { kind: 'message', id: 1, by: BEN, text: 'Popcorn?', atMs: 42 },
    ]);
  });

  it('keeps no message the server refused, and rejects', async () => {
    const { session, together } = joined();
    together.message.mockRejectedValueOnce(gone());

    const sent = session.message('Popcorn?', BEN);

    await expect(sent).rejects.toBeInstanceOf(KromaApiError);
    expect(session.chat.snapshot().entries).toEqual([]);
  });

  it.each([
    ['nothing but spaces', '   '],
    ['more than 200 characters', 'a'.repeat(201)],
  ])('refuses %s, and sends nothing', async (_name, text) => {
    const { session, together } = joined();

    const sent = session.message(text, BEN);

    await expect(sent).rejects.toThrow();
    expect(together.message).not.toHaveBeenCalled();
  });

  it('sends a message of 200 characters', async () => {
    const { session, together } = joined();

    await session.message('a'.repeat(200), BEN);

    expect(together.message).toHaveBeenCalledTimes(1);
  });

  it('keeps no message the server took once stopped', async () => {
    const { session } = joined();

    const sent = session.message('Popcorn?', BEN);
    session.stop();
    await sent;

    expect(session.chat.snapshot().entries).toEqual([]);
  });
});

describe('RoomSession stopping', () => {
  it('halts the player and stops when the room ends', async () => {
    const { player, reports, feed, send } = joined(playingAt(1));
    await settle();

    send(roomFrame(room({ phase: 'ended', seq: 2 })));
    await vi.advanceTimersByTimeAsync(30_000);

    expect([player.playing, feed.listening, reports]).toEqual([
      false,
      0,
      [{ state: 'loading', seq: 1 }],
    ]);
  });

  it.each([
    [
      'a fetch',
      ({ together, open }: ReturnType<typeof joined>) => {
        together.room.mockRejectedValueOnce(gone());
        open();
      },
    ],
    [
      'a command',
      ({ session, together }: ReturnType<typeof joined>) => {
        together.command.mockRejectedValueOnce(gone());
        session.seek(9000);
      },
    ],
    [
      'a report',
      ({ session, together }: ReturnType<typeof joined>) => {
        together.report.mockRejectedValueOnce(gone());
        session.ready();
      },
    ],
  ])('takes a 404 to %s as the room gone, and leaves the player playing', async (_name, act) => {
    const running = joined(playingAt(1));
    await settle();

    act(running);
    await settle();

    expect([
      running.session.snapshot(),
      running.player.playing,
      running.feed.listening,
      running.told.mock.calls.length,
    ]).toEqual([
      { room: { ...playingAt(1), phase: 'ended' }, change: null, leftOut: null },
      true,
      0,
      1,
    ]);
  });

  it.each([
    ['an answer that is not a 404', new KromaApiError(500, 'unavailable')],
    ['a request that never reached the server', new TypeError('offline')],
  ])('keeps going after %s', async (_name, error) => {
    const { session, together, feed, open } = joined();
    together.room.mockRejectedValueOnce(error);

    open();
    await settle();

    expect([session.snapshot().room.phase, feed.listening]).toEqual(['paused', 1]);
  });

  it('pays no heed to a 404 that comes once stopped', async () => {
    const { session, together } = joined();
    together.command.mockRejectedValueOnce(gone());
    session.seek(9000);

    session.stop();
    await settle();

    expect(session.snapshot().room.phase).toBe('paused');
  });

  it('fetches nothing for an open that comes once stopped', async () => {
    const { session, together, open } = joined();
    session.stop();

    open();
    await settle();

    expect(together.room).not.toHaveBeenCalled();
  });

  it('stops syncing, reporting and listening once stopped', async () => {
    const { session, time, reports, feed } = joined();
    await vi.advanceTimersByTimeAsync(1000);

    session.stop();
    await vi.advanceTimersByTimeAsync(60_000);

    expect([time.mock.calls.length, reports.length, feed.listening]).toEqual([8, 1, 0]);
  });

  it('lets go of the socket once however often it stops', () => {
    const { session, feed } = joined();

    session.stop();
    session.stop();

    expect(feed.closes).toBe(1);
  });

  it('listens once however often it starts', () => {
    const { session, feed } = joined();

    session.start();

    expect([feed.listening, feed.closes]).toEqual([1, 1]);
  });

  it('leaves its room and stops', async () => {
    const { session, together, reports, feed } = joined();

    await session.leave();
    await vi.advanceTimersByTimeAsync(30_000);

    expect([together.leave.mock.calls, reports.length, feed.listening]).toEqual([
      [['room-1', together.sit.mock.calls[0]?.[1]]],
      1,
      0,
    ]);
  });

  it('reads its room as ended once left, and leaves the player playing', async () => {
    const { session, player, told } = joined(playingAt(1));
    await settle();

    await session.leave();

    expect([session.snapshot(), player.playing, told.mock.calls.length]).toEqual([
      { room: { ...playingAt(1), phase: 'ended' }, change: null, leftOut: null },
      true,
      1,
    ]);
  });

  it('stops without leaving its room once handed over to another screen', async () => {
    const { session, feed, together, player } = joined(playingAt(3));

    session.handOver();
    await vi.advanceTimersByTimeAsync(5000);

    expect(together.leave).not.toHaveBeenCalled();
    expect(feed.listening).toBe(0);
    expect(session.snapshot()).toMatchObject({ room: { phase: 'ended' }, leftOut: null });
    expect(player.playing).toBe(true);
  });

  it('settles a leave the server refused', async () => {
    const { session, together } = joined();
    together.leave.mockRejectedValueOnce(gone());

    await expect(session.leave()).resolves.toBeUndefined();
  });
});
