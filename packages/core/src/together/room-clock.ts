import { monotonicNow, repeat, type Schedule, scheduleTimeout } from './timing';

const SAMPLES = 8;
const RESYNC_MS = 30_000;
const ADOPT_MS = 50;

interface Sample {
  offsetMs: number;
  roundTripMs: number;
}

const shorter = (best: Sample | null, next: Sample | null): Sample | null =>
  next !== null && (best === null || next.roundTripMs < best.roundTripMs) ? next : best;

/** `readServerMs` is one reading of the server's clock in Unix ms, built from
 * `client.server.time()`. `now` is a local monotonic clock in ms, by default
 * `performance.now()`. */
export interface RoomClockOptions {
  readServerMs: () => Promise<number>;
  now?: () => number;
  schedule?: Schedule;
}

/** The server's clock as this device estimates it, the NTP way. `start()` syncs
 * at once, then every 30 s and on each `foreground()`: eight readings in a row,
 * keeping the one with the shortest round trip. A failed reading is skipped, a
 * sync with none left keeps the estimate it had, and a new estimate replaces
 * the held one only when it moved by more than 50 ms. `serverNow()` is null
 * until a first sync kept a reading. */
export class RoomClock {
  private readonly read: () => Promise<number>;
  private readonly now: () => number;
  private readonly schedule: Schedule;
  private offsetMs: number | null = null;
  private syncing = false;
  private cancel: (() => void) | null = null;

  constructor(options: RoomClockOptions) {
    this.read = options.readServerMs;
    this.now = options.now ?? monotonicNow;
    this.schedule = options.schedule ?? scheduleTimeout;
  }

  start(): void {
    this.stop();
    this.cancel = repeat(this.schedule, RESYNC_MS, () => void this.sync());
    void this.sync();
  }

  serverNow(): number | null {
    return this.offsetMs === null ? null : this.now() + this.offsetMs;
  }

  foreground(): void {
    void this.sync();
  }

  stop(): void {
    this.cancel?.();
    this.cancel = null;
  }

  private async sync(): Promise<void> {
    if (this.syncing || this.cancel === null) {
      return;
    }
    this.syncing = true;
    const best = await this.bestOf(SAMPLES, null);
    this.syncing = false;
    if (best !== null) {
      this.adopt(best.offsetMs);
    }
  }

  private async bestOf(remaining: number, best: Sample | null): Promise<Sample | null> {
    if (remaining === 0 || this.cancel === null) {
      return best;
    }
    return this.bestOf(remaining - 1, shorter(best, await this.sample()));
  }

  private async sample(): Promise<Sample | null> {
    const before = this.now();
    try {
      const serverMs = await this.read();
      const after = this.now();
      return { offsetMs: serverMs - (before + after) / 2, roundTripMs: after - before };
    } catch {
      return null;
    }
  }

  private adopt(offsetMs: number): void {
    if (this.offsetMs === null || Math.abs(offsetMs - this.offsetMs) > ADOPT_MS) {
      this.offsetMs = offsetMs;
    }
  }
}
