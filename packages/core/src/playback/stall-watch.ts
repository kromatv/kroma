const STALL_MS = 2000;
const MIN_AHEAD_SEC = 0.5;
const HAVE_FUTURE_DATA = 3;
const MOVED_SEC = 0.02;
const RESUMED_POLLS = 2;

/** How often [`StallWatch.observe`] expects to be fed. */
export const STALL_POLL_MS = 500;

export const STALL_NUDGE_SEC = 0.1;

/**
 * One poll of a media element. `currentTime` and `bufferedEnd` need only share a
 * clock, so either the element's own or an anchored absolute one will do.
 */
export interface StallSample {
  currentTime: number;
  bufferedEnd: number;
  paused: boolean;
  ended?: boolean;
  seeking?: boolean;
  /** The element's `readyState`, where the backend has one. A backend that
   * exposes none is taken at its buffer's word. */
  readyState?: number;
}

/** What to do about a stall, in ascending cost. */
export type StallStep = 'nudge' | 'recover' | 'restart';

const LADDER: readonly StallStep[] = ['nudge', 'nudge', 'recover', 'restart'];

/** What one sample amounts to: whether the playhead is stuck with something left
 * to play, and the rung to take about it. `step` is `null` on every sample but
 * the one that hands a rung out, which is one per `STALL_MS`. */
export interface StallVerdict {
  step: StallStep | null;
  stalled: boolean;
}

const MOVING: StallVerdict = { step: null, stalled: false };

/** Watches one element for a playhead that has stopped with buffer ahead of it.
 * The ladder resets only when playback actually resumes. */
export interface StallWatch {
  observe(sample: StallSample, nowMs: number): StallVerdict;
}

export function stallWatch(): StallWatch {
  return new PlayheadLadder();
}

function isIdle(sample: StallSample): boolean {
  return (
    sample.paused ||
    sample.ended === true ||
    sample.seeking === true ||
    (sample.readyState ?? HAVE_FUTURE_DATA) < HAVE_FUTURE_DATA ||
    sample.bufferedEnd - sample.currentTime < MIN_AHEAD_SEC
  );
}

class PlayheadLadder implements StallWatch {
  private mark = Number.NaN;
  private since = 0;
  private taken = 0;
  private advances = 0;
  private stuck = false;

  observe(sample: StallSample, nowMs: number): StallVerdict {
    if (isIdle(sample)) {
      this.reset();
      return MOVING;
    }
    const moved = Number.isNaN(this.mark) || Math.abs(sample.currentTime - this.mark) > MOVED_SEC;
    this.mark = sample.currentTime;
    return moved ? this.advanced(nowMs) : this.held(nowMs);
  }

  private reset(): void {
    this.mark = Number.NaN;
    this.taken = 0;
    this.advances = 0;
  }

  private advanced(nowMs: number): StallVerdict {
    this.since = nowMs;
    this.stuck = false;
    this.advances += 1;
    if (this.advances >= RESUMED_POLLS) {
      this.taken = 0;
    }
    return MOVING;
  }

  private held(nowMs: number): StallVerdict {
    this.advances = 0;
    // A stall persists between rungs: only movement ends it.
    if (nowMs - this.since < STALL_MS) {
      return { step: null, stalled: this.stuck };
    }
    this.stuck = true;
    const step = LADDER[this.taken] ?? null;
    if (step) {
      this.taken += 1;
      this.since = nowMs;
    }
    return { step, stalled: true };
  }
}
