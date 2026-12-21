import type { KromaClient } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import { CallEvent, PeerId, type Room } from '@kromatv/client/together';
import { Listeners } from '../../cast/google-cast/listeners';
import type { RoomFrameListener } from '../room-session-options';
import { type Schedule, scheduleTimeout } from '../timing';
import type { CallMedia, CallVoice, MicrophoneRefusal } from './call-media';
import { CallLinks, type CallNames } from './call-links';
import { talksElsewhere, voicesFor } from './call-plan';
import { VoiceWatch } from './voice-watch';

/** Where the person's microphone stands in a room's call. */
export type MicState = 'off' | 'opening' | 'on' | MicrophoneRefusal;

/** What a room's call is on one device: whether the server takes calls at
 * all, the person's microphone, and who is heard right now, the person
 * included. */
export interface RoomCallState {
  open: boolean;
  mic: MicState;
  speaking: ReadonlySet<UserId>;
}

/** The calls a {@link RoomCall} makes. */
export interface RoomCallClient {
  together: Pick<KromaClient['together'], 'call' | 'signal' | 'speaking' | 'iceServers'>;
}

/** The room's session as a call follows it. */
export interface CallRoomSource {
  subscribe: (watcher: () => void) => () => void;
  snapshot: () => { room: Room };
}

/** `session` is the room the call follows, `viewer` the person, `listen` the
 * event socket and `media` the platform's sound. `name` makes the random part
 * of this device's names in the call. */
export interface RoomCallOptions {
  client: RoomCallClient;
  session: CallRoomSource;
  viewer: UserId | null;
  media: CallMedia;
  listen: (listener: RoomFrameListener) => () => void;
  schedule?: Schedule;
  name?: () => string;
}

const QUIET: RoomCallState = { open: false, mic: 'off', speaking: new Set() };

function randomName(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(8));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** One device in a room's call (PLAY-142 to PLAY-160): it hears every other
 * member who talks, as soon as the server says it takes calls, and talks
 * while the person keeps the microphone on. The microphone starts off
 * (PLAY-143), and goes off here when the person talks from another device
 * (PLAY-151). Nothing is kept once the call stops. `subscribe` and `snapshot`
 * are the shape `useSyncExternalStore` takes. */
export class RoomCall {
  private readonly options: RoomCallOptions;
  private readonly names: CallNames;
  private readonly watchers = new Listeners();
  private readonly watch: VoiceWatch;
  private state: RoomCallState = QUIET;
  private links: CallLinks | null = null;
  private voice: CallVoice | null = null;
  private stops: (() => void)[] = [];
  private run: object | null = null;

  constructor(options: RoomCallOptions) {
    this.options = options;
    const name = (options.name ?? randomName)();
    this.names = { talker: PeerId.parse(`t${name}`), listener: PeerId.parse(`l${name}`) };
    this.watch = new VoiceWatch({
      schedule: options.schedule ?? scheduleTimeout,
      onChange: (heard) => this.spoke(heard),
    });
  }

  subscribe = (watcher: () => void): (() => void) => this.watchers.add(watcher);

  snapshot = (): RoomCallState => this.state;

  start(): void {
    this.stop();
    const run = {};
    this.run = run;
    this.options.client.together
      .iceServers(this.room().id)
      .then(({ iceServers }) => this.opened(run, iceServers))
      .catch(() => undefined);
  }

  stop(): void {
    const talking = this.state.mic === 'on';
    this.run = null;
    this.stops.forEach((stop) => stop());
    this.stops = [];
    this.links?.close();
    this.links = null;
    this.silence();
    this.change(QUIET);
    if (talking) {
      this.leavePart();
    }
  }

  /** Turns the microphone on, unless it is on or opening. */
  async talk(): Promise<void> {
    const { mic } = this.state;
    if (this.links && mic !== 'on' && mic !== 'opening') {
      this.change({ ...this.state, mic: 'opening' });
      this.took(await this.options.media.microphone());
    }
  }

  /** Turns the microphone off at once (PLAY-144). */
  mute(): void {
    const talking = this.state.mic === 'on';
    this.silence();
    this.change({ ...this.state, mic: 'off' });
    if (talking) {
      this.leavePart();
    }
  }

  private took(voice: CallVoice | MicrophoneRefusal): void {
    const waited = this.run !== null && this.state.mic === 'opening';
    if (typeof voice === 'string') {
      this.change({ ...this.state, mic: waited ? voice : this.state.mic });
    } else if (waited) {
      this.speakWith(voice);
    } else {
      voice.stop();
    }
  }

  private opened(run: object, iceServers: readonly RTCIceServer[]): void {
    if (this.run !== run) {
      return;
    }
    const { client, media, session, listen } = this.options;
    const schedule = this.options.schedule ?? scheduleTimeout;
    const roomId = this.room().id;
    this.links = new CallLinks({ roomId, names: this.names, client, media, iceServers, schedule });
    this.stops.push(
      session.subscribe(() => this.follow()),
      listen({ onOpen: () => undefined, onEvent: (frame) => this.heard(frame) }),
    );
    this.change({ ...this.state, open: true });
    this.follow();
  }

  private speakWith(voice: CallVoice): void {
    this.voice = voice;
    this.links?.speak(voice);
    this.watch.start(voice);
    this.change({ ...this.state, mic: 'on' });
    this.takePart();
  }

  private silence(): void {
    this.links?.speak(null);
    this.watch.stop();
    this.voice?.stop();
    this.voice = null;
    this.hearing(this.options.viewer, { speaking: false });
  }

  private takePart(): void {
    const part = { peer: this.names.talker, mic: true, camera: false };
    this.options.client.together.call(this.room().id, part).catch(() => this.mute());
  }

  private leavePart(): void {
    const part = { peer: this.names.talker, mic: false, camera: false };
    this.options.client.together.call(this.room().id, part).catch(() => undefined);
  }

  private spoke(heard: { speaking: boolean }): void {
    this.hearing(this.options.viewer, heard);
    this.options.client.together.speaking(this.room().id, heard).catch(() => undefined);
  }

  private follow(): void {
    const room = this.room();
    const { viewer } = this.options;
    if (room.phase === 'ended') {
      this.stop();
      return;
    }
    this.links?.hear(voicesFor(room, viewer));
    if (this.state.mic === 'on' && talksElsewhere(room, viewer, this.names.talker)) {
      this.silence();
      this.change({ ...this.state, mic: 'off' });
    }
    this.forgetQuiet(room);
  }

  private forgetQuiet(room: Room): void {
    const talking = new Set(room.members.filter((m) => m.call?.mic).map((m) => m.userId));
    const speaking = [...this.state.speaking].filter((userId) => talking.has(userId));
    if (speaking.length !== this.state.speaking.size) {
      this.change({ ...this.state, speaking: new Set(speaking) });
    }
  }

  private heard(frame: unknown): void {
    const event = CallEvent.safeParse(frame).data;
    if (!event || event.roomId !== this.room().id) {
      return;
    }
    if (event.type === 'together.signal') {
      this.links?.heard(event);
    } else if (event.userId !== this.options.viewer) {
      this.hearing(event.userId, event);
    }
  }

  private hearing(userId: UserId | null, { speaking }: { speaking: boolean }): void {
    if (!userId || this.state.speaking.has(userId) === speaking) {
      return;
    }
    const next = new Set(this.state.speaking);
    if (speaking) {
      next.add(userId);
    } else {
      next.delete(userId);
    }
    this.change({ ...this.state, speaking: next });
  }

  private room(): Room {
    return this.options.session.snapshot().room;
  }

  private change(state: RoomCallState): void {
    this.state = state;
    this.watchers.notify();
  }
}
