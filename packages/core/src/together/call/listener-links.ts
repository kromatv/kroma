import type { UserId } from '@kromatv/client/accounts';
import type { Peer, Signal } from '@kromatv/client/together';
import type { CallLink } from './call-link';
import { type CallLinksOptions, linkBetween } from './call-links-options';
import type { CallSending } from './call-media';
import { peerKey } from './call-plan';
import { faceBitrate } from './face-bitrate';
import { TALKER_STAYS_MS } from './staying-open';

const NOTHING: CallSending = { voice: null, camera: null };

/** A device's connections to everyone who hears and sees it, one from each
 * device that offered, which this one answers while it sends something. It
 * answers only the people it is told are in the room, and hangs up on whoever
 * leaves it. Once this device goes quiet, the connections it has carry nothing
 * and rest, so turning the microphone or the camera on again reaches everyone
 * at once. */
export class ListenerLinks {
  private readonly options: CallLinksOptions;
  private readonly links = new Map<string, { from: Peer; link: CallLink }>();
  private allowed: ReadonlySet<UserId> = new Set();
  private sending: CallSending | null = null;

  constructor(options: CallLinksOptions) {
    this.options = options;
  }

  /** Answers `people` alone from now on. */
  allow(people: ReadonlySet<UserId>): void {
    this.allowed = people;
    for (const { from, link } of this.links.values()) {
      if (!people.has(from.userId)) {
        this.hangUp(from, link);
      }
    }
  }

  /** Sends `sending` to everyone from now on, or nothing with null, which also
   * leaves offers unanswered. */
  send(sending: CallSending | null): void {
    this.sending = sending;
    for (const { link } of this.links.values()) {
      void link.send(sending ?? NOTHING);
      if (sending) {
        link.wake();
      } else {
        link.rest(TALKER_STAYS_MS);
      }
    }
  }

  /** Hangs up on everyone. */
  close(): void {
    this.sending = null;
    this.allow(new Set());
  }

  /** A setup message a listener sent. */
  heard(from: Peer, signal: Signal): void {
    if (signal.type === 'offer') {
      this.answer(from, signal.sdp);
    } else if (signal.type === 'candidate') {
      void this.links.get(peerKey(from))?.link.path(signal.candidate);
    }
  }

  private answer(from: Peer, sdp: string): void {
    if (!this.sending || !this.allowed.has(from.userId)) {
      return;
    }
    const key = peerKey(from);
    this.links.get(key)?.link.close();
    const failed = () => this.hangUp(from, link);
    const link: CallLink = linkBetween(
      { from: this.options.names.talker, to: from },
      this.options,
      { failed },
    );
    this.links.set(key, { from, link });
    link.answer(sdp, this.sending).then(() => this.share(), failed);
  }

  private share(): void {
    const bitrate = faceBitrate(this.links.size);
    for (const { link } of this.links.values()) {
      void link.limit(bitrate);
    }
  }

  private hangUp(from: Peer, link: CallLink): void {
    link.close();
    if (this.links.get(peerKey(from))?.link === link) {
      this.links.delete(peerKey(from));
      this.share();
    }
  }
}
