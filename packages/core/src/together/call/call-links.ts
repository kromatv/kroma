import type { UserId } from '@kromatv/client/accounts';
import type { Peer } from '@kromatv/client/together';
import type { CallLinksOptions, SignalFrame } from './call-links-options';
import type { CallSending } from './call-media';
import { ListenerLinks } from './listener-links';
import { TalkerLinks } from './talker-links';

/** Every connection of one device in a room's call: one to each device it
 * hears and sees, and one from each device that hears and sees it. */
export class CallLinks {
  private readonly names: CallLinksOptions['names'];
  private readonly talkers: TalkerLinks;
  private readonly listeners: ListenerLinks;

  constructor(options: CallLinksOptions) {
    this.names = options.names;
    this.talkers = new TalkerLinks(options);
    this.listeners = new ListenerLinks(options);
  }

  /** Hears and sees `talkers`, and nobody else. */
  hear(talkers: readonly Peer[]): void {
    this.talkers.hear(talkers);
  }

  /** Hears and sees nobody, with no connection kept for it. */
  hearNobody(): void {
    this.talkers.close();
  }

  /** Plays the voices of everyone it hears, or keeps them silent. */
  voices(heard: { aloud: boolean }): void {
    this.talkers.voices(heard);
  }

  /** Has connections with `people` alone. */
  allow(people: ReadonlySet<UserId>): void {
    this.talkers.allow(people);
    this.listeners.allow(people);
  }

  /** Sends `sending` to everyone who hears and sees this device, or nothing
   * with null. */
  send(sending: CallSending | null): void {
    this.listeners.send(sending);
  }

  heard({ from, to, signal }: SignalFrame): void {
    if (to === this.names.talker) {
      this.listeners.heard(from, signal);
    } else if (to === this.names.listener) {
      this.talkers.heard(from, signal);
    }
  }

  close(): void {
    this.talkers.close();
    this.listeners.close();
  }
}
