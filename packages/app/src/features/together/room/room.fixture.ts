import type { PlayerController } from '@kromatv/ui';
import type { UserId } from '@kromatv/client/accounts';
import {
  type MemberReport,
  Room,
  type RoomCommand,
  type RoomWatch,
} from '@kromatv/client/together';
import { type RoomFrameListener, RoomSession, type TogetherPlayer } from '@kromatv/core';
import { vi } from 'vitest';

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
    command: vi.fn((_roomId: string, command: RoomCommand) => {
      commands.push(command);
      return Promise.resolve(held);
    }),
    watch: vi.fn((_roomId: string, _watch: RoomWatch) => Promise.resolve(held)),
    report: vi.fn((_roomId: string, report: MemberReport) => {
      reports.push(report);
      return Promise.resolve();
    }),
    leave: vi.fn(() => Promise.resolve()),
    react: vi.fn(() => Promise.resolve()),
    message: vi.fn(() => Promise.resolve()),
    iceServers: vi.fn(() => Promise.resolve({ iceServers: [] })),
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
 * {@link roomServer} and {@link roomSocket}, and its server and socket. The
 * test stops it. */
export function startedSession(held: Room = heldRoom(), viewer: UserId | null = null) {
  const api = roomServer(held);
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

function stillState() {
  return {
    cur: 30,
    dur: 100,
    bufEnd: null,
    seekPreview: null,
    playing: false,
    waiting: false,
    ready: true,
    error: null,
    endedNonce: 0,
    surface: 'video',
    volume: 1,
    muted: false,
    rate: 1,
    audioTracks: [],
    audioIndex: 0,
    subtitles: [],
    subtitleIndex: null,
    qualities: [],
    qualityId: 'auto',
    audioFilter: 'off',
    audioFilterSupported: false,
    pipActive: false,
    fullscreen: false,
  } satisfies Partial<PlayerController>;
}

function stillCommands() {
  return {
    togglePlay: vi.fn(),
    seekTo: vi.fn(),
    skip: vi.fn(),
    scrubPreview: vi.fn(),
    scrubCommit: vi.fn(),
    setVolume: vi.fn(),
    toggleMute: vi.fn(),
    setRate: vi.fn(),
    setAudio: vi.fn(),
    setSubtitle: vi.fn(),
    setQuality: vi.fn(),
    setAudioFilter: vi.fn(),
    togglePip: vi.fn(),
    toggleFullscreen: vi.fn(),
    getStats: () => ({}),
  } satisfies Partial<PlayerController>;
}

/** A paused player controller whose every command is a spy. */
export function stillController(over: Partial<PlayerController> = {}): PlayerController {
  return { ...stillState(), ...stillCommands(), ...over };
}
