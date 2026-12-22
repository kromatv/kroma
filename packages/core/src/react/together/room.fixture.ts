import type { UserId } from '@kromatv/client/accounts';
import {
  type MemberReport,
  type PeerId,
  Room,
  type RoomCommand,
  type RoomWatch,
} from '@kromatv/client/together';
import { type RoomFrameListener, RoomSession, type TogetherPlayer } from '../../together';
import { vi } from 'vitest';
import type { RoomControls } from './room-controller';

/** A room paused 30 seconds in, with Ana watching, as the server sends it. */
export function heldRoom(over: Partial<Room> = {}): Room {
  return Room.parse({
    id: 'room-1',
    itemId: 'm1',
    phase: 'paused',
    anchor: { positionMs: 30_000, atServerMs: 0 },
    seq: 4,
    members: [{ userId: 'u-ana', name: 'Ana', state: 'watching' }],
    ...over,
  });
}

/** The room calls of a server that answers every command and move with `held`
 * and takes every reaction and message, and the commands and reports it was
 * sent. */
export function roomServer(held: Room = heldRoom()) {
  const commands: RoomCommand[] = [];
  const reports: MemberReport[] = [];
  const together = {
    room: vi.fn(() => Promise.resolve(held)),
    sit: vi.fn(() => Promise.resolve(held)),
    command: vi.fn((_roomId: string, command: RoomCommand) => {
      commands.push(command);
      return Promise.resolve(held);
    }),
    watch: vi.fn((_roomId: string, _watch: RoomWatch) => Promise.resolve(held)),
    report: vi.fn((_roomId: string, report: MemberReport) => {
      reports.push(report);
      return Promise.resolve();
    }),
    leave: vi.fn((_roomId: string, _seat?: PeerId) => Promise.resolve()),
    react: vi.fn(() => Promise.resolve()),
    message: vi.fn(() => Promise.resolve()),
    iceServers: vi.fn(() => Promise.resolve({ iceServers: [] })),
    call: vi.fn(() => Promise.resolve(held)),
    signal: vi.fn(() => Promise.resolve()),
  };
  const server = { time: vi.fn(() => Promise.resolve({ nowMs: Date.now() })) };
  return { together, server, commands, reports };
}

/** A socket a test speaks for: `send` hands a frame to whoever listens. */
export function roomSocket() {
  const heard: { listener: RoomFrameListener | null; closes: number } = {
    listener: null,
    closes: 0,
  };
  const listen = (listener: RoomFrameListener) => {
    heard.listener = listener;
    return () => {
      heard.closes += 1;
    };
  };
  const send = (frame: unknown) => heard.listener?.onEvent(frame);
  return { heard, listen, send };
}

function stillPlayer(): TogetherPlayer {
  return {
    positionMs: () => 0,
    play: () => undefined,
    pause: () => undefined,
    seek: () => Promise.resolve(),
    canChangeRate: () => true,
  };
}

/** A {@link RoomSession} on `held` for `viewer`, started over
 * `api` and {@link roomSocket}, and its server and socket. The test stops it. */
export function startedSession(
  held: Room = heldRoom(),
  viewer: UserId | null = null,
  api: ReturnType<typeof roomServer> = roomServer(held),
) {
  const wire = roomSocket();
  const session = new RoomSession({
    client: api,
    room: held,
    viewer,
    player: stillPlayer(),
    listen: wire.listen,
  });
  session.start();
  return { session, held, ...api, ...wire };
}

/** A paused player's controls whose every command is a spy, its volume and
 * its subtitles among them, which a room leaves to the person. */
export function stillControls(over: Partial<RoomControls> = {}) {
  return {
    dur: 100,
    playing: false,
    rate: 1,
    togglePlay: vi.fn(),
    seekTo: vi.fn(),
    skip: vi.fn(),
    setRate: vi.fn(),
    scrubPreview: vi.fn(),
    scrubCommit: vi.fn(),
    setVolume: vi.fn(),
    setSubtitle: vi.fn(),
    ...over,
  };
}
