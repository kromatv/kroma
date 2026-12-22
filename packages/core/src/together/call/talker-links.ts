import type { Peer, Signal } from '@kromatv/client/together';
import type { CallLink } from './call-link';
import { type CallLinksOptions, linkBetween } from './call-links-options';
import { peerKey } from './call-plan';

const RETRY_MS = 1_000;
const RETRY_MOST_MS = 30_000;

/** A device's connections to everyone it hears and sees: one to each device
 * that talks, which this one offers. One that failed is offered again a moment
 * later while its talker still talks, and less often each time it fails. */
export class TalkerLinks {
  private readonly options: CallLinksOptions;
  private readonly links = new Map<string, CallLink>();
  private readonly failures = new Map<string, number>();
  private talkers = new Map<string, Peer>();

  constructor(options: CallLinksOptions) {
    this.options = options;
  }

  /** Hears and sees `talkers`, and nobody else. */
  hear(talkers: readonly Peer[]): void {
    const before = this.talkers;
    this.talkers = new Map(talkers.map((talker) => [peerKey(talker), talker]));
    for (const [key, talker] of before) {
      if (!this.talkers.has(key)) {
        this.failures.delete(key);
        this.hangUp(talker);
      }
    }
    for (const talker of talkers) {
      this.listen(talker);
    }
  }

  /** A setup message a talker sent back. */
  heard(from: Peer, signal: Signal): void {
    const link = this.links.get(peerKey(from));
    if (signal.type === 'answer') {
      link?.accept(signal.sdp).catch(() => undefined);
    } else if (signal.type === 'candidate') {
      void link?.path(signal.candidate);
    }
  }

  private listen(talker: Peer): void {
    const key = peerKey(talker);
    if (this.links.has(key) || !this.talkers.has(key)) {
      return;
    }
    const failed = () => this.failed(talker, link);
    const ends = { from: this.options.names.listener, to: talker };
    const link: CallLink = linkBetween(ends, this.options, {
      failed,
      up: () => this.failures.delete(key),
      face: (picture) => this.options.onFace(talker.userId, picture),
    });
    this.links.set(key, link);
    link.offer().catch(failed);
  }

  private failed(talker: Peer, link: CallLink): void {
    const key = peerKey(talker);
    if (this.links.get(key) !== link) {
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
    this.links.get(key)?.close();
    if (this.links.delete(key)) {
      this.options.onFace(talker.userId, null);
    }
  }
}
