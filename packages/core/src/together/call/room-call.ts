import type { KromaClient } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import { CallEvent, type Room } from '@kromatv/client/together';
import { deviceNamed, newName } from '../device-name';
import type { RoomFrameListener } from '../room-session-options';
import { type Schedule, scheduleTimeout } from '../timing';
import { Watched } from '../watched';
import { CallLinks } from './call-links';
import type { CallLinksOptions, CallNames } from './call-links-options';
import type { CallCamera, CallDevice, CallMedia, CallRefusal, CallVoice } from './call-media';
import { CallPart, type PartOn } from './call-part';
import { audienceFor, camerasFull, hearsHere, talkersFor, talksElsewhere } from './call-plan';
import { CLOSED_CALL, facedIn, heardIn, hushedIn, type RoomCallState } from './call-state';
import { OwnDevice } from './own-device';
import { watchVoice } from './voice-watch';

/** The calls a {@link RoomCall} makes. */
export interface RoomCallClient {
  together: Pick<KromaClient['together'], 'call' | 'signal' | 'speaking' | 'iceServers'>;
}

/** The room's session as a call follows it. */
export interface CallRoomSource {
  subscribe: (watcher: () => void) => () => void;
  snapshot: () => { room: Room };
}

/** The screen a person watches on, as a device they hold beside it takes it:
 * one that is `voiced` plays the voices, so the device plays them only while
 * its microphone is on (PLAY-166), and one that is `mute` cannot, so the device
 * always does (PLAY-167). */
export type ScreenBeside = 'voiced' | 'mute';

/** `session` is the room the call follows, `viewer` the person, `listen` the
 * event socket and `media` the platform's sound and pictures, null on a device
 * that has none for a call and only marks who talks (PLAY-154). `beside` is the
 * screen the person watches on, for a device they hold beside it, which leaves
 * the faces to that screen. `name` makes the random part of this device's names in the
 * call. */
export interface RoomCallOptions {
  client: RoomCallClient;
  session: CallRoomSource;
  viewer: UserId | null;
  media: CallMedia | null;
  listen: (listener: RoomFrameListener) => () => void;
  beside?: ScreenBeside;
  schedule?: Schedule;
  name?: () => string;
}

const idle = (): void => undefined;

const noDevice = () => Promise.resolve<CallRefusal>('missing');

type CallDevices = Pick<CallMedia, 'allowed' | 'microphone' | 'camera'>;

const noDevices: CallDevices = { microphone: noDevice };

/** One device in a room's call (PLAY-142 to PLAY-167): it hears and sees every
 * other member who talks or shows their face, as soon as the server says it
 * takes calls, and sends the person's own voice and face while they keep the
 * microphone and the camera on. Both start off (PLAY-143), and go off here
 * when the person uses them from another device (PLAY-151), whose voices then
 * play there and not here. Nothing is kept
 * once the call stops. `subscribe` and `snapshot` are the shape
 * `useSyncExternalStore` takes. */
export class RoomCall extends Watched<RoomCallState> {
  private readonly options: RoomCallOptions;
  private readonly schedule: Schedule;
  private readonly names: CallNames;
  private readonly mic: OwnDevice<CallVoice>;
  private readonly camera: OwnDevice<CallCamera>;
  private readonly part: CallPart;
  private links: CallLinks | null = null;
  private watched: CallVoice | null = null;
  private unwatch: () => void = idle;
  private stops: (() => void)[] = [];
  private run: object | null = null;

  constructor(options: RoomCallOptions) {
    super(CLOSED_CALL);
    const devices = options.media ?? noDevices;
    this.options = options;
    this.schedule = options.schedule ?? scheduleTimeout;
    const name = (options.name ?? newName)();
    this.names = { talker: deviceNamed('t', name), listener: deviceNamed('l', name) };
    const onChange = () => this.turned();
    const allowed = (device: CallDevice) => async () => devices.allowed?.(device) ?? false;
    this.mic = new OwnDevice({
      allowed: allowed('microphone'),
      open: (lost) => devices.microphone(lost),
      onChange,
    });
    this.camera = new OwnDevice({
      allowed: allowed('camera'),
      open: (lost) => devices.camera?.(lost) ?? noDevice(),
      onChange,
    });
    this.part = new CallPart({
      viewer: options.viewer,
      put: (on) => options.client.together.call(this.room().id, { peer: this.names.talker, ...on }),
      onRefused: (kept, { full }) => this.refused(kept, full ? 'full' : 'off'),
    });
  }

  start(): void {
    this.stop();
    const { client, media } = this.options;
    if (!media) {
      this.join();
      return;
    }
    const run = {};
    this.run = run;
    client.together
      .iceServers(this.room().id)
      .then(({ iceServers }) => this.opened(run, { media, iceServers }))
      .catch(idle);
  }

  stop(): void {
    this.run = null;
    this.stops.forEach((stop) => stop());
    this.stops = [];
    this.mic.turnOff();
    this.camera.turnOff();
    this.links?.close();
    this.links = null;
    this.change(CLOSED_CALL);
  }

  /** Turns the microphone on, unless it is on or opening. */
  async talk(): Promise<void> {
    if (this.links) {
      await this.mic.turnOn();
    }
  }

  /** Turns the microphone off at once (PLAY-144). */
  mute(): void {
    this.mic.turnOff();
  }

  /** Turns the camera on, unless it is on or opening, or the room has as many
   * as it takes (PLAY-150). Settles once the server took it. */
  async show(): Promise<void> {
    if (!this.links) {
      return;
    }
    if (camerasFull(this.room(), this.options.viewer)) {
      this.camera.turnOff('full');
      return;
    }
    await this.camera.turnOn();
    await this.part.settled();
  }

  /** Turns the camera off at once. */
  hide(): void {
    this.camera.turnOff();
  }

  private opened(run: object, means: Pick<CallLinksOptions, 'media' | 'iceServers'>): void {
    if (this.run !== run) {
      return;
    }
    this.links = new CallLinks({
      ...means,
      roomId: this.room().id,
      names: this.names,
      client: this.options.client,
      schedule: this.schedule,
      faces: !this.options.beside,
      onFace: (userId, picture) => this.change(facedIn(this.state, userId, picture)),
    });
    this.change({ ...this.state, open: true });
    this.join();
  }

  private join(): void {
    const { session, listen } = this.options;
    this.stops.push(
      session.subscribe(() => this.follow()),
      listen({ onOpen: idle, onEvent: (frame) => this.heard(frame) }),
    );
    this.follow();
  }

  private turned(): void {
    const voice = this.mic.recorded;
    const camera = this.camera.recorded;
    const on = { mic: this.mic.coming, camera: this.camera.coming };
    this.links?.send(on.mic || on.camera ? { voice, camera } : null);
    this.hear();
    this.watch(voice);
    const { viewer } = this.options;
    const now = { ...this.state, mic: this.mic.state, camera: this.camera.state };
    this.change(viewer ? facedIn(now, viewer, camera?.picture ?? null) : now);
    this.part.tell(on);
  }

  private refused(kept: PartOn, why: 'full' | 'off'): void {
    if (!kept.mic && this.mic.coming) {
      this.mic.turnOff();
    }
    if (!kept.camera && this.camera.coming) {
      this.camera.turnOff(why);
    }
  }

  private watch(voice: CallVoice | null): void {
    if (voice === this.watched) {
      return;
    }
    this.unwatch();
    this.unwatch = idle;
    this.watched = voice;
    if (voice) {
      const onChange = (heard: { speaking: boolean }) => this.spoke(heard);
      this.unwatch = watchVoice(voice, { schedule: this.schedule, onChange });
    } else {
      this.hearing(this.options.viewer, { speaking: false });
    }
  }

  private spoke(heard: { speaking: boolean }): void {
    this.hearing(this.options.viewer, heard);
    this.options.client.together.speaking(this.room().id, heard).catch(idle);
  }

  private follow(): void {
    const room = this.room();
    const { viewer } = this.options;
    if (room.phase === 'ended') {
      this.stop();
      return;
    }
    this.links?.allow(audienceFor(room, viewer));
    this.hear();
    if (this.part.answeredBy(room) && talksElsewhere(room, viewer, this.names.talker)) {
      this.part.forget();
      this.mic.turnOff();
      this.camera.turnOff();
    }
    this.change(hushedIn(this.state, room));
  }

  private hear(): void {
    const { viewer, beside } = this.options;
    if (beside === 'voiced' && !this.mic.coming) {
      this.links?.hearNobody();
      return;
    }
    const room = this.room();
    this.links?.voices({ aloud: hearsHere(room, viewer, this.names.talker) });
    this.links?.hear(talkersFor(room, viewer));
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

  private hearing(userId: UserId | null, heard: { speaking: boolean }): void {
    if (userId) {
      this.change(heardIn(this.state, userId, heard));
    }
  }

  private room(): Room {
    return this.options.session.snapshot().room;
  }
}
