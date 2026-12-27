import type { TogetherPlayer } from './together-player';

type Seeking = Pick<TogetherPlayer, 'seek'>;

/** Seeks `player`, and settles once it did or would not. */
export const seekQuietly = (player: Seeking, positionMs: number): Promise<void> =>
  Promise.resolve()
    .then(() => player.seek(positionMs))
    .catch(() => undefined);

/** Seeks one player and learns how long its seeks take. `aheadMs()` is the
 * average of the seeks so far, weighted toward the latest, and 0 before the
 * first; `seek` never rejects. */
export class PlayerSeeker {
  private readonly player: Seeking;
  private readonly now: () => number;
  private meanMs = 0;
  private measured = false;
  private lastAtMs = Number.NEGATIVE_INFINITY;
  private unsettled = 0;

  constructor(player: Seeking, now: () => number) {
    this.player = player;
    this.now = now;
  }

  async seek(targetMs: number): Promise<void> {
    const startedAt = this.now();
    this.lastAtMs = startedAt;
    this.unsettled += 1;
    await seekQuietly(this.player, targetMs);
    this.unsettled -= 1;
    const tookMs = this.now() - startedAt;
    this.meanMs = this.measured ? (this.meanMs + tookMs) / 2 : tookMs;
    this.measured = true;
  }

  busy(): boolean {
    return this.unsettled > 0;
  }

  aheadMs(): number {
    return this.meanMs;
  }

  sinceLastMs(): number {
    return this.now() - this.lastAtMs;
  }
}
