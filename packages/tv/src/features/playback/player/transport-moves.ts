import type { TvEngine } from '#tv/shared/playback/engine';

const END_MARGIN_SEC = 0.5;

export function togglePaused(engine: Pick<TvEngine, 'isPaused' | 'play' | 'pause'> | null): void {
  if (engine?.isPaused()) {
    engine.play();
  } else {
    engine?.pause();
  }
}

/** Where a seek to `sec` lands in a stream `totalSec` long: never before its start,
 * and just short of its end where the end is known. */
export function seekTarget(totalSec: number, sec: number): number {
  const latest = totalSec > 0 ? totalSec - END_MARGIN_SEC : sec;
  return Math.max(0, Math.min(latest, sec));
}
