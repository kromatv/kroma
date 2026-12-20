const START_MS = 50;
const SETTLE_MS = 20;
const SEEK_MS = 1500;
const CATCH_UP_MS = 5000;
const MAX_RATE_STEP = 0.05;
const JUMP_TOLERANCE_MS = 500;
const JUMP_INTERVAL_MS = 10_000;

/** One comparison of a player with its room. `driftMs` is the player minus the
 * room, so positive is ahead; `rate` is the player's current rate, or null on a
 * player that cannot change it; `sinceSeekMs` is infinite before the first seek. */
export interface DriftReading {
  driftMs: number;
  rate: number | null;
  sinceSeekMs: number;
}

/** What to do about a drift: nothing, play at `rate`, or seek to the room. */
export type Correction = { kind: 'keep' } | { kind: 'rate'; rate: number } | { kind: 'seek' };

const KEEP: Correction = { kind: 'keep' };
const SEEK: Correction = { kind: 'seek' };

const clampStep = (step: number) => Math.min(MAX_RATE_STEP, Math.max(-MAX_RATE_STEP, step));

function byRate(driftMs: number, rate: number): Correction {
  const offMs = Math.abs(driftMs);
  if (offMs > SEEK_MS) {
    return SEEK;
  }
  if (offMs >= (rate === 1 ? START_MS : SETTLE_MS)) {
    return { kind: 'rate', rate: 1 - clampStep(driftMs / CATCH_UP_MS) };
  }
  return rate === 1 ? KEEP : { kind: 'rate', rate: 1 };
}

function byJump({ driftMs, sinceSeekMs }: DriftReading): Correction {
  return Math.abs(driftMs) > JUMP_TOLERANCE_MS && sinceSeekMs >= JUMP_INTERVAL_MS ? SEEK : KEEP;
}

/** The drift ladder. A player that can change rate leaves 50 ms alone, corrects
 * up to 1.5 s by playing at most 5% faster or slower until it is within 20 ms,
 * and seeks past that. One that cannot tolerates 500 ms, then seeks at most once
 * every 10 s. */
export function driftCorrection(reading: DriftReading): Correction {
  return reading.rate === null ? byJump(reading) : byRate(reading.driftMs, reading.rate);
}
