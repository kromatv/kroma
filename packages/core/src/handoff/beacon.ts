// The beacon goes up at the server, which any phone can list, and where the platform can also on
// the network, which only a phone nearby can hear. The grant always goes through the server.

import { type DeviceId, KromaApiError, type KromaClient } from '@kromatv/client';
import type { AuthResult, PairingStatus } from '@kromatv/client/accounts';
import type { HandoffBeacon } from '@kromatv/client/handoff';
import { type LinkRecord, linkRecord } from './link-record';
import type { LanDiscoveryBridge } from './sources';

/** What the gate screens show while the TV waits: the name a phone sees, and
 * the check string that says which row in that list is this TV. */
export interface HandoffBeaconView {
  name: string;
  check: string;
}

export interface HandoffLoopOptions {
  client: KromaClient;
  deviceId: DeviceId;
  /** Publish the beacon on this device's own link as well, when the platform
   * has a DNS-SD stack to publish it with. A phone that hears the record has
   * proved it is in the room, which is worth more than any address the server
   * can infer, so this is what makes handoff work across a routed home or a
   * dual-stack one. Absent on a shell that cannot publish. */
  publish?: NonNullable<LanDiscoveryBridge['publish']>;
  /** What this TV calls itself in the phone's list. */
  name: string;
  platform: string;
  /** The beacon to show, or null while there is none: announcing, or refused.
   * A refusal the server will not take back stops the loop for good. */
  onBeacon: (beacon: HandoffBeaconView | null) => void;
  onAuthenticated: (result: AuthResult) => void;
}

const RETRY_MS = 15_000;

// This origin may not announce (403), a session is wanted (401) or the server predates handoff
// (404). Everything else is worth another try.
const FINAL_REFUSALS = new Set([401, 403, 404]);

const refusedForGood = (error: unknown) =>
  error instanceof KromaApiError && FINAL_REFUSALS.has(error.status);

/** The running beacon. */
export interface HandoffBeaconHandle {
  /** Take it down, rather than leave it on every nearby phone until its TTL:
   * the TV signed in, or the screen went away. */
  stop: () => void;
  /** Say it under another name. The platform is often slower than the first
   * announce - webOS and Tizen both answer through a bus callback - so the
   * beacon that went up under "webOS" has to become the one under "Salon"
   * without a phone ever holding both. */
  rename: (next: string) => void;
}

class HandoffLoop {
  private readonly opts: HandoffLoopOptions;
  private readonly record: LinkRecord;
  private name: string;
  private stopped = false;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private secret = '';
  // An answer to an older round is taken down, or a second loop would run on a beacon nothing
  // shows.
  private round = 0;

  constructor(opts: HandoffLoopOptions) {
    this.opts = opts;
    this.name = opts.name;
    this.record = linkRecord(opts.publish);
  }

  async begin(): Promise<void> {
    this.round += 1;
    const mine = this.round;
    try {
      const beacon = await this.announce();
      if (this.stale(mine)) {
        this.leave(beacon.secret);
        return;
      }
      this.raise(beacon, mine);
    } catch (error) {
      if (!this.stale(mine)) {
        this.announceFailed(error);
      }
    }
  }

  stop(): void {
    const { secret } = this;
    this.giveUp();
    if (secret) {
      this.leave(secret);
    }
  }

  rename(next: string): void {
    if (this.stopped || next === this.name) {
      return;
    }
    this.name = next;
    clearTimeout(this.timer);
    void this.begin();
  }

  private stale(mine: number): boolean {
    return this.stopped || mine !== this.round;
  }

  // The old secret retires its beacon at once, so a phone never lists this television twice.
  private announce(): Promise<HandoffBeacon> {
    const { client, deviceId, platform } = this.opts;
    return client.handoff.announce({
      deviceId,
      name: this.name,
      platform,
      ...(this.secret ? { prevSecret: this.secret } : {}),
    });
  }

  private raise(beacon: HandoffBeacon, mine: number): void {
    const { handle, check, proof } = beacon;
    this.secret = beacon.secret;
    this.record.replace({
      state: 'waiting',
      handle,
      name: this.name,
      platform: this.opts.platform,
      server: beacon.instanceId,
      check,
      proof,
    });
    this.opts.onBeacon({ name: this.name, check });
    this.pollIn(beacon.pollSecs * 1000, mine);
  }

  private announceFailed(error: unknown): void {
    if (refusedForGood(error)) {
      this.giveUp();
      return;
    }
    this.lower();
    this.wait(RETRY_MS, () => void this.begin());
  }

  private pollIn(every: number, mine: number): void {
    this.wait(every, () => void this.poll(every, mine));
  }

  private async poll(every: number, mine: number): Promise<void> {
    try {
      const status = await this.opts.client.handoff.poll(this.secret);
      if (this.stale(mine) || this.concluded(status)) {
        return;
      }
    } catch (error) {
      if (this.stale(mine)) {
        return;
      }
      if (refusedForGood(error)) {
        this.giveUp();
        return;
      }
    }
    this.pollIn(every, mine);
  }

  private concluded(status: PairingStatus): boolean {
    if (status.status === 'expired') {
      void this.begin();
      return true;
    }
    if (status.status === 'authorized') {
      this.signIn(status);
      return true;
    }
    return false;
  }

  private signIn(grant: AuthResult): void {
    const { token, accessToken, mediaTicket, user } = grant;
    this.lower();
    this.opts.onAuthenticated({ token, accessToken, mediaTicket, user });
  }

  private wait(ms: number, run: () => void): void {
    if (!this.stopped) {
      this.timer = setTimeout(run, ms);
    }
  }

  private giveUp(): void {
    this.stopped = true;
    clearTimeout(this.timer);
    this.lower();
  }

  private lower(): void {
    this.secret = '';
    this.record.clear();
    this.opts.onBeacon(null);
  }

  private leave(secret: string): void {
    this.opts.client.handoff.leave(secret).catch(() => undefined);
  }
}

/** Start announcing this TV and watching for a grant. */
export function startHandoff(opts: HandoffLoopOptions): HandoffBeaconHandle {
  const loop = new HandoffLoop(opts);
  void loop.begin();
  return { stop: () => loop.stop(), rename: (next) => loop.rename(next) };
}
