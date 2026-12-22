import {
  type MemberReport,
  type PeerId,
  type Room,
  type RoomCommand,
  type RoomWatch,
  Watcher,
} from '@kromatv/client/together';
import { vi } from 'vitest';
import { RoomSession } from './room-session';
import type { RoomFrameListener } from './room-session-options';
import { FakePlayer, playingFromZero, room, serverNow } from './together.fixture';

export const ME = Watcher.parse({ userId: 'u-me', name: 'Me' });

export const pausedAt = (seq: number) =>
  room({ phase: 'paused', anchor: { positionMs: 0, atServerMs: 0 }, seq });

export const playingAt = (seq: number) => ({ ...playingFromZero(), seq });

export const roomFrame = (held: object, change?: object) => ({
  type: 'together.room',
  room: held,
  change,
});

export function socket({ openAtOnce = false } = {}) {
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

export function server(held: Room) {
  const commands: RoomCommand[] = [];
  const reports: MemberReport[] = [];
  const together = {
    room: vi.fn(() => Promise.resolve(held)),
    sit: vi.fn((_roomId: string, _seat: PeerId) => Promise.resolve(held)),
    command: vi.fn((_roomId: string, command: RoomCommand) => {
      commands.push(command);
      return Promise.resolve(held);
    }),
    report: vi.fn((_roomId: string, { state, seq }: MemberReport) => {
      reports.push({ state, seq });
      return Promise.resolve();
    }),
    watch: vi.fn((_roomId: string, _watch: RoomWatch) => Promise.resolve(held)),
    leave: vi.fn((_roomId: string, _seat?: PeerId) => Promise.resolve()),
    react: vi.fn(() => Promise.resolve()),
    message: vi.fn(() => Promise.resolve()),
  };
  const time = vi.fn(() => Promise.resolve({ nowMs: serverNow() }));
  return { client: { together, server: { time } }, together, time, commands, reports };
}

export function joined(held: Room = pausedAt(3), wire = socket(), api = server(held)) {
  const player = new FakePlayer();
  const session = new RoomSession({
    client: api.client,
    room: held,
    player,
    listen: wire.listen,
    viewer: ME.userId,
    now: () => Date.now(),
  });
  session.start();
  const told = vi.fn();
  session.subscribe(told);
  return { session, player, told, ...wire, ...api };
}
