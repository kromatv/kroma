import type { KromaClient } from '@kromatv/client';
import type { CallEvent, Peer, PeerId, RoomId, Signal } from '@kromatv/client/together';
import type { Schedule } from '../timing';
import type { CallMedia, CallVoice } from './call-media';
import { CallLink } from './call-link';
import { peerKey } from './call-plan';

const RETRY_MS = 2_000;

/** A setup message as the event socket brings it. */
export type SignalFrame = Extract<CallEvent, { type: 'together.signal' }>;

/** The names one device takes in a room's call: one the listeners reach it
 * by while it talks, the other it listens by. */
export interface CallNames {
  talker: PeerId;
  listener: PeerId;
}

/** What {@link CallLinks} works with. */
export interface CallLinksOptions {
  roomId: RoomId;
  names: CallNames;
  client: { together: Pick<KromaClient['together'], 'signal'> };
  media: CallMedia;
  iceServers: readonly RTCIceServer[];
  schedule: Schedule;
}

/** Every connection of one device in a room's call: one to each device it
 * hears, which it offers, and one from each device that hears it, which it
 * answers while its microphone is on. Each connection sends its setup
 * messages one after the other, so they arrive in order. A connection that
 * failed is offered again a moment later, while its talker still talks. */
export class CallLinks {
  private readonly options: CallLinksOptions;
  private readonly listening = new Map<string, CallLink>();
  private readonly talking = new Map<string, CallLink>();
  private talkers = new Set<string>();
  private voice: CallVoice | null = null;

  constructor(options: CallLinksOptions) {
    this.options = options;
  }

  /** Hears the voices of `talkers`, and nobody else's. */
  hear(talkers: readonly Peer[]): void {
    this.talkers = new Set(talkers.map(peerKey));
    for (const [key, link] of this.listening) {
      if (!this.talkers.has(key)) {
        this.drop(this.listening, key, link);
      }
    }
    for (const talker of talkers) {
      if (!this.listening.has(peerKey(talker))) {
        this.listen(talker);
      }
    }
  }

  /** Answers the devices that hear this one with `voice` from now on, or
   * hangs up on them all with null. */
  speak(voice: CallVoice | null): void {
    this.voice = voice;
    if (!voice) {
      this.dropAll(this.talking);
    }
  }

  heard({ from, to, signal }: SignalFrame): void {
    const { names } = this.options;
    if (to === names.talker) {
      this.asTalker(from, signal);
    } else if (to === names.listener) {
      this.asListener(from, signal);
    }
  }

  close(): void {
    this.talkers.clear();
    this.dropAll(this.listening);
    this.speak(null);
  }

  private listen(talker: Peer): void {
    const key = peerKey(talker);
    const link: CallLink = this.link(talker, this.options.names.listener, () => {
      this.drop(this.listening, key, link);
      this.options.schedule(() => this.again(talker), RETRY_MS);
    });
    this.listening.set(key, link);
    link.offer().catch(() => this.drop(this.listening, key, link));
  }

  private again(talker: Peer): void {
    const key = peerKey(talker);
    if (this.talkers.has(key) && !this.listening.has(key)) {
      this.listen(talker);
    }
  }

  private asTalker(from: Peer, signal: Signal): void {
    const key = peerKey(from);
    if (signal.type === 'candidate') {
      void this.talking.get(key)?.path(signal.candidate);
      return;
    }
    if (signal.type !== 'offer' || !this.voice) {
      return;
    }
    this.talking.get(key)?.close();
    const link: CallLink = this.link(from, this.options.names.talker, () => {
      this.drop(this.talking, key, link);
    });
    this.talking.set(key, link);
    link.answer(signal.sdp, this.voice).catch(() => this.drop(this.talking, key, link));
  }

  private asListener(from: Peer, signal: Signal): void {
    const link = this.listening.get(peerKey(from));
    if (signal.type === 'answer') {
      link?.accept(signal.sdp).catch(() => undefined);
    } else if (signal.type === 'candidate') {
      void link?.path(signal.candidate);
    }
  }

  private link(to: Peer, from: PeerId, onFailed: () => void): CallLink {
    const { client, media, roomId, iceServers } = this.options;
    let sent = Promise.resolve();
    const send = (signal: Signal) => {
      const next = () => client.together.signal(roomId, { from, to, signal });
      sent = sent.then(next).catch(() => undefined);
    };
    return new CallLink(media.connect(iceServers), send, onFailed);
  }

  private drop(links: Map<string, CallLink>, key: string, link: CallLink): void {
    if (links.get(key) === link) {
      links.delete(key);
    }
    link.close();
  }

  private dropAll(links: Map<string, CallLink>): void {
    for (const link of links.values()) {
      link.close();
    }
    links.clear();
  }
}
