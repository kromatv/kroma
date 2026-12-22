import type { UserId } from '@kromatv/client/accounts';
import type { Peer, Signal } from '@kromatv/client/together';
import type { CallLink } from './call-link';
import { type CallLinksOptions, linkBetween } from './call-links-options';
import { peerKey } from './call-plan';
import { LISTENER_STAYS_MS } from './staying-open';

const RETRY_MS = 1_000;
const RETRY_MOST_MS = 30_000;

/** A device's connections to everyone it hears and sees: one to each device
 * that talks, which this one offers. One that failed is offered again a moment
 * later while its talker still talks, and less often each time it fails. One
 * whose talker went quiet rests, and carries again the moment they are back. */
export class TalkerLinks {
  private readonly options: CallLinksOptions;
  private readonly links = new Map<string, { talker: Peer; link: CallLink }>();
  private readonly failures = new Map<string, number>();
  private talkers = new Map<string, Peer>();
  private heardVoices = { aloud: true };

  constructor(options: CallLinksOptions) {
    this.options = options;
  }

  /** Keeps no connection to anyone but `people`. */
  allow(people: ReadonlySet<UserId>): void {
    for (const { talker } of this.links.values()) {
      if (!people.has(talker.userId)) {
        this.hangUp(talker);
      }
    }
  }

  /** Hears and sees `talkers`, and nobody else. */
  hear(talkers: readonly Peer[]): void {
    const before = this.talkers;
    this.talkers = new Map(talkers.map((talker) => [peerKey(talker), talker]));
    for (const [key, talker] of before) {
      if (!this.talkers.has(key)) {
        this.failures.delete(key);
        this.rest(talker);
      }
    }
    for (const talker of talkers) {
      this.listen(talker);
    }
  }

  /** Plays the voices of everyone it hears, or keeps them silent, with every
   * connection left as it is. */
  voices(heard: { aloud: boolean }): void {
    this.heardVoices = heard;
    for (const { link } of this.links.values()) {
      link.voice(heard);
    }
  }

  /** Hears and sees nobody, with no connection kept. */
  close(): void {
    this.talkers.clear();
    this.allow(new Set());
  }

  /** A setup message a talker sent back. */
  heard(from: Peer, signal: Signal): void {
    const link = this.links.get(peerKey(from))?.link;
    if (signal.type === 'answer') {
      link?.accept(signal.sdp).catch(() => undefined);
    } else if (signal.type === 'candidate') {
      void link?.path(signal.candidate);
    }
  }

  private listen(talker: Peer): void {
    const key = peerKey(talker);
    if (!this.talkers.has(key) || this.hears(talker)) {
      return;
    }
    const failed = () => this.failed(talker, link);
    const ends = { from: this.options.names.listener, to: talker };
    const link: CallLink = linkBetween(ends, this.options, {
      failed,
      up: () => this.failures.delete(key),
      face: (picture) => this.options.onFace(talker.userId, picture),
    });
    this.links.set(key, { talker, link });
    link.voice(this.heardVoices);
    link.offer({ face: this.options.faces }).catch(failed);
  }

  private hears(talker: Peer): boolean {
    const link = this.links.get(peerKey(talker))?.link;
    if (!link?.wake()) {
      return link !== undefined;
    }
    if (link.lasting) {
      this.options.onFace(talker.userId, link.picture);
      return true;
    }
    this.hangUp(talker);
    return false;
  }

  private rest(talker: Peer): void {
    const link = this.links.get(peerKey(talker))?.link;
    if (link?.lasting) {
      link.rest(LISTENER_STAYS_MS);
      this.options.onFace(talker.userId, null);
    } else {
      this.hangUp(talker);
    }
  }

  private failed(talker: Peer, link: CallLink): void {
    const key = peerKey(talker);
    if (this.links.get(key)?.link !== link) {
      return;
    }
    const failures = this.failures.get(key) ?? 0;
    this.failures.set(key, failures + 1);
    this.hangUp(talker);
    const wait = Math.min(RETRY_MOST_MS, RETRY_MS * 2 ** failures);
    this.options.schedule(() => this.listen(talker), wait);
  }

  private hangUp(talker: Peer): void {
    const key = peerKey(talker);
    this.links.get(key)?.link.close();
    if (this.links.delete(key)) {
      this.options.onFace(talker.userId, null);
    }
  }
}
