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
import { socket } from '../room-session.fixture';
import { room } from '../together.fixture';
import type {
  CallCamera,
  CallConnection,
  CallConnectionEvents,
  CallMedia,
  CallRefusal,
  CallSending,
  CallVoice,
} from './call-media';
import { RoomCall, type ScreenBeside } from './room-call';

export const ME = UserId.parse('u-me');
export const ANA = UserId.parse('u-ana');
export const NAME = 'a1b2';
export const STUN = [{ urls: ['stun:stun.cloudflare.com:3478'] }];

export const peer = (userId: UserId, name: string) => ({ userId, peer: PeerId.parse(name) });

export function member(userId: UserId, talksFrom?: string) {
  const call = talksFrom ? { peer: talksFrom, mic: true, camera: false } : undefined;
  return { userId, name: userId, state: 'watching', call };
}

export function seen(userId: UserId, from = `t${userId}`) {
  return { ...member(userId), call: { peer: from, mic: false, camera: true } };
}

export function roomOf(members: object[], phase = 'playing', seq = room().seq): Room {
  return Room.parse({ ...room(), phase, members, seq });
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

export const speakingFrame = (userId: UserId, heard: { speaking: boolean }) => ({
  type: 'together.speaking',
  roomId: 'room-1',
  userId,
  ...heard,
});

function keeping<T, R>(into: T[], answer: R): (value: T) => Promise<R> {
  return (value) => {
    into.push(value);
    return Promise.resolve(answer);
  };
}

export class FakeConnection implements CallConnection {
  events: CallConnectionEvents | null = null;
  readonly asked: { face: boolean }[] = [];
  aloud: boolean | null = null;
  readonly answered: string[] = [];
  readonly sent: CallSending[] = [];
  readonly limits: number[] = [];
  readonly accepted: string[] = [];
  readonly paths: IceCandidate[] = [];
  closed = false;

  on = (events: CallConnectionEvents): void => {
    this.events = events;
  };

  offer = keeping(this.asked, 'v=0 offer');

  voice = ({ aloud }: { aloud: boolean }): void => {
    this.aloud = aloud;
  };

  answer = (sdp: string, sending: CallSending): Promise<string> => {
    this.answered.push(sdp);
    this.sent.push(sending);
    return Promise.resolve('v=0 answer');
  };

  send = keeping(this.sent, undefined);

  limit = keeping(this.limits, undefined);

  accept = keeping(this.accepted, undefined);

  path = keeping(this.paths, undefined);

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

export class FakeCamera implements CallCamera {
  readonly picture = { id: 'own' };
  stopped = false;

  stop = (): void => {
    this.stopped = true;
  };
}

interface FakeDevices {
  allowed?: boolean;
  voice?: CallVoice | CallRefusal;
  camera?: CallCamera | CallRefusal;
}

/** A device's microphone and camera, each answering at once, and connections
 * a test speaks for: every one made, and `lost`, which takes a device back. */
export function fakeMedia({
  allowed,
  voice = new FakeVoice(),
  camera = new FakeCamera(),
}: FakeDevices = {}) {
  const connections: FakeConnection[] = [];
  const lost: (() => void)[] = [];
  const opening =
    <T>(answer: T) =>
    (taken: () => void) => {
      lost.push(taken);
      return Promise.resolve(answer);
    };
  const media: CallMedia = {
    allowed: allowed === undefined ? undefined : () => Promise.resolve(allowed),
    microphone: opening(voice),
    camera: opening(camera),
    connect: () => {
      const connection = new FakeConnection();
      connections.push(connection);
      return connection;
    },
  };
  return { media, connections, lost };
}

export class FakeSession {
  private readonly watchers = new Set<() => void>();
  private held: Room;

  constructor(held: Room) {
    this.held = held;
  }

  subscribe = (watcher: () => void): (() => void) => {
    this.watchers.add(watcher);
    return () => this.watchers.delete(watcher);
  };

  snapshot = (): { room: Room } => ({ room: this.held });

  set(next: Room): void {
    this.held = next;
    this.watchers.forEach((watcher) => watcher());
  }
}

interface CallSetup extends FakeDevices {
  beside?: ScreenBeside;
  old?: boolean;
  full?: boolean;
}

function taking(held: Room, { full }: CallSetup = {}) {
  return ({ peer: name, mic, camera }: MemberCall): Room => {
    const call = { peer: name, mic, camera: camera && !full };
    const members = held.members.map((one) => (one.userId === ME ? { ...one, call } : one));
    return { ...held, members };
  };
}

export function fakeClient(held: Room, setup?: CallSetup) {
  const signals: SignalSend[] = [];
  const parts: MemberCall[] = [];
  const spoken: boolean[] = [];
  const take = taking(held, setup);
  const together = {
    iceServers: vi.fn((_roomId: RoomId) =>
      setup?.old
        ? Promise.reject(new KromaApiError(404, 'not found'))
        : Promise.resolve({ iceServers: STUN }),
    ),
    call: vi.fn((_roomId: RoomId, part: MemberCall) => {
      parts.push(part);
      return Promise.resolve(take(part));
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
  const { media, connections, lost } = fakeMedia(setup);
  const feed = socket();
  const { beside } = setup ?? {};
  const heard = { listen: feed.listen, beside };
  const options = { client: server.client, session, viewer: ME, media, ...heard };
  const call = new RoomCall({ ...options, name: () => NAME });
  return { call, options, session, server, connections, feed, lost };
}
