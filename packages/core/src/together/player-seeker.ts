import type { TogetherPlayer } from './together-player';

/** Seeks one player and learns how long its seeks take. `aheadMs()` is the
 * average of the seeks so far, weighted toward the latest, and 0 before the
 * first; `seek` never rejects. */
export class PlayerSeeker {
  private readonly player: Pick<TogetherPlayer, 'seek'>;
  private readonly now: () => number;
  private meanMs = 0;
  private measured = false;
  private lastAtMs = Number.NEGATIVE_INFINITY;
  private unsettled = 0;

  constructor(player: Pick<TogetherPlayer, 'seek'>, now: () => number) {
    this.player = player;
    this.now = now;
  }

  async seek(targetMs: number): Promise<void> {
    const startedAt = this.now();
    this.lastAtMs = startedAt;
    this.unsettled += 1;
    await Promise.resolve()
      .then(() => this.player.seek(targetMs))
      .catch(() => undefined);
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
