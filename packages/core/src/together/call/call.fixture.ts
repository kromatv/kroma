import { KromaApiError } from '@kromatv/client';
import { UserId } from '@kromatv/client/accounts';
import {
  type IceCandidate,
  type MemberCall,
  PeerId,
  Room,
  type RoomId,
  type SignalSend,
} from '@kromatv/client/together';
import { vi } from 'vitest';
import { Listeners } from '../../cast/google-cast/listeners';
import { socket } from '../room-session.fixture';
import { room } from '../together.fixture';
import type {
  CallConnection,
  CallConnectionEvents,
  CallMedia,
  CallVoice,
  MicrophoneRefusal,
} from './call-media';
import { RoomCall } from './room-call';

export const ME = UserId.parse('u-me');
export const ANA = UserId.parse('u-ana');
export const NAME = 'a1b2';
export const STUN = [{ urls: ['stun:stun.cloudflare.com:3478'] }];

export const peer = (userId: UserId, name: string) => ({ userId, peer: PeerId.parse(name) });

export function member(userId: UserId, talksFrom?: string) {
  const call = talksFrom ? { peer: talksFrom, mic: true, camera: false } : undefined;
  return { userId, name: userId, state: 'watching', call };
}

export function roomOf(members: object[], phase = 'playing'): Room {
  return Room.parse({ ...room(), phase, members });
}

export const signalFrame = (
  from: { userId: UserId; peer: string },
  to: string,
  signal: object,
) => ({
  type: 'together.signal',
  roomId: 'room-1',
  from,
  to,
  signal,
});

export class FakeConnection implements CallConnection {
  events: CallConnectionEvents | null = null;
  offers = 0;
  readonly answered: string[] = [];
  readonly accepted: string[] = [];
  readonly paths: IceCandidate[] = [];
  closed = false;

  on = (events: CallConnectionEvents): void => {
    this.events = events;
  };

  offer = (): Promise<string> => {
    this.offers += 1;
    return Promise.resolve('v=0 offer');
  };

  answer = (sdp: string): Promise<string> => {
    this.answered.push(sdp);
    return Promise.resolve('v=0 answer');
  };

  accept = (sdp: string): Promise<void> => {
    this.accepted.push(sdp);
    return Promise.resolve();
  };

  path = (candidate: IceCandidate): Promise<void> => {
    this.paths.push(candidate);
    return Promise.resolve();
  };

  close = (): void => {
    this.closed = true;
  };
}

export class FakeVoice implements CallVoice {
  stopped = false;
  private readonly levels: number[];

  constructor(levels: readonly number[] = []) {
    this.levels = [...levels];
  }

  level = (): number => this.levels.shift() ?? 0;

  stop = (): void => {
    this.stopped = true;
  };
}

export function fakeMedia(voice: CallVoice | MicrophoneRefusal = new FakeVoice()) {
  const connections: FakeConnection[] = [];
  const media: CallMedia = {
    microphone: () => Promise.resolve(voice),
    connect: () => {
      const connection = new FakeConnection();
      connections.push(connection);
      return connection;
    },
  };
  return { media, connections };
}

export class FakeSession {
  private readonly watchers = new Listeners();
  private held: Room;

  constructor(held: Room) {
    this.held = held;
  }

  subscribe = (watcher: () => void): (() => void) => this.watchers.add(watcher);

  snapshot = (): { room: Room } => ({ room: this.held });

  set(next: Room): void {
    this.held = next;
    this.watchers.notify();
  }
}

interface CallSetup {
  voice?: CallVoice | MicrophoneRefusal;
  old?: boolean;
}

export function fakeClient(held: Room, setup?: CallSetup) {
  const signals: SignalSend[] = [];
  const parts: MemberCall[] = [];
  const spoken: boolean[] = [];
  const together = {
    iceServers: vi.fn((_roomId: RoomId) =>
      setup?.old
        ? Promise.reject(new KromaApiError(404, 'not found'))
        : Promise.resolve({ iceServers: STUN }),
    ),
    call: vi.fn((_roomId: RoomId, part: MemberCall) => {
      parts.push(part);
      return Promise.resolve(held);
    }),
    signal: vi.fn((_roomId: RoomId, send: SignalSend) => {
      signals.push(send);
      return Promise.resolve();
    }),
    speaking: vi.fn((_roomId: RoomId, heard: { speaking: boolean }) => {
      spoken.push(heard.speaking);
      return Promise.resolve();
    }),
  };
  return { client: { together }, signals, parts, spoken };
}

export function callIn(held: Room, setup?: CallSetup) {
  const session = new FakeSession(held);
  const server = fakeClient(held, setup);
  const { media, connections } = fakeMedia(setup?.voice);
  const feed = socket();
  const options = { client: server.client, session, viewer: ME, media, listen: feed.listen };
  const call = new RoomCall({ ...options, name: () => NAME });
  return { call, options, session, server, connections, feed };
}
