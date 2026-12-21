import { KromaApiError } from '@kromatv/client';
import { type MemberReport, type Room, type RoomCommand, Watcher } from '@kromatv/client/together';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { type RoomFrameListener, RoomSession } from './room-session';
import { FakePlayer, playingFromZero, room, serverNow, settle } from './together.fixture';

const ANA = { userId: 'u-ana', name: 'Ana' };
const BEN = Watcher.parse({ userId: 'u-ben', name: 'Ben' });

const pausedAt = (seq: number) =>
  room({ phase: 'paused', anchor: { positionMs: 0, atServerMs: 0 }, seq });

const playingAt = (seq: number) => ({ ...playingFromZero(), seq });

const roomFrame = (held: object, change?: object) => ({
  type: 'together.room',
  room: held,
  change,
});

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

function socket({ openAtOnce = false } = {}) {
  const feed: { listening: number; closes: number; last: RoomFrameListener | null } = {
    listening: 0,
    closes: 0,
    last: null,
  };
  const listen = (listener: RoomFrameListener) => {
    feed.listening += 1;
    feed.last = listener;
    if (openAtOnce) {
      listener.onOpen();
    }
    return () => {
      feed.listening -= 1;
      feed.closes += 1;
    };
  };
  const open = () => feed.last?.onOpen();
  const send = (frame: unknown) => feed.last?.onEvent(frame);
  return { feed, listen, open, send };
}

function server(held: Room) {
  const commands: RoomCommand[] = [];
  const reports: MemberReport[] = [];
  const together = {
    room: vi.fn(async () => held),
    command: vi.fn(async (_roomId: string, command: RoomCommand) => {
      commands.push(command);
      return held;
    }),
    report: vi.fn(async (_roomId: string, report: MemberReport) => {
      reports.push(report);
    }),
    leave: vi.fn(async () => undefined),
    react: vi.fn(async () => undefined),
    message: vi.fn(async () => undefined),
  };
  const time = vi.fn(async () => ({ nowMs: serverNow() }));
  return { client: { together, server: { time } }, together, time, commands, reports };
}

function joined(held: Room = pausedAt(3), wire = socket()) {
  const player = new FakePlayer();
  const api = server(held);
  const session = new RoomSession({
    client: api.client,
    room: held,
    player,
    listen: wire.listen,
    now: () => Date.now(),
  });
  session.start();
  const told = vi.fn();
  session.subscribe(told);
  return { session, player, told, ...wire, ...api };
}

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

    expect(session.snapshot()).toEqual({ room: next, change: { by: ANA, kind: 'play' } });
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

    expect([player.playing, session.snapshot()]).toEqual([true, { room: next, change: null }]);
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

    expect([player.playing, session.snapshot()]).toEqual([true, { room: next, change: null }]);
  });

  it('reports for its room', () => {
    const { together } = joined();

    expect(together.report.mock.calls).toEqual([['room-1', { state: 'loading', seq: 3 }]]);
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
  ])('reports the player being %s', (_name, act, state) => {
    const { session, reports } = joined();

    act(session);

    expect(reports.at(-1)).toEqual({ state, seq: 3 });
  });

  it('reports watching again back in the foreground', () => {
    const { session, reports } = joined();
    session.background();

    session.foreground();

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

    expect(session.chat.snapshot()).toEqual({ entries: [], unread: 0 });
  });

  it('tells the watchers of what is said', () => {
    const { session, send } = joined();
    const told = vi.fn();
    session.chat.subscribe(told);

    send(messageFrame());

    expect(told).toHaveBeenCalledTimes(1);
  });

  it('forgets what was said once stopped', () => {
    const { session, send } = joined();
    send(messageFrame());
    send(reactionFrame());

    session.stop();

    expect(session.chat.snapshot()).toEqual({ entries: [], unread: 0 });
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
    ]).toEqual([{ room: { ...playingAt(1), phase: 'ended' }, change: null }, true, 0, 1]);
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
      [['room-1']],
      1,
      0,
    ]);
  });

  it('reads its room as ended once left, and leaves the player playing', async () => {
    const { session, player, told } = joined(playingAt(1));
    await settle();

    await session.leave();

    expect([session.snapshot(), player.playing, told.mock.calls.length]).toEqual([
      { room: { ...playingAt(1), phase: 'ended' }, change: null },
      true,
      1,
    ]);
  });

  it('settles a leave the server refused', async () => {
    const { session, together } = joined();
    together.leave.mockRejectedValueOnce(gone());

    await expect(session.leave()).resolves.toBeUndefined();
  });
});
