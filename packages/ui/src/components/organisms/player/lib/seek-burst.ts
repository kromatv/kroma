import type { SeekPress } from '../hooks/use-seek-nudge.hook';

const TAP_STEP = 10;
// Sized so the first repeat of a hold covers about as much ground as a tap;
// any less and holding would be slower than tapping repeatedly.
const HOLD_BASE = 120;
const HOLD_GROWTH = 4;
// So even a long hold on a long film stays steerable.
const HOLD_MAX = 1800;
// Well above a remote's repeat interval (~100 ms) and well below the pace of
// deliberate presses, which must stay exactly TAP_STEP apiece.
const REPEAT_MS = 300;
// Clamp on the gap between two repeats, so a stalled frame cannot jump.
const MAX_TICK_S = 0.25;

/** A run of presses that will land as one seek, from `origin` to `target`. */
export interface Burst {
  origin: number;
  target: number;
  startedAt: number;
  lastAt: number;
  dir: -1 | 1;
  /** How many times the hold's starting pace it is moving at: 1 for taps. */
  rate: number;
}

interface Press {
  dir: -1 | 1;
  press: SeekPress;
  now: number;
  cur: number;
  dur: number;
}

type Step = Pick<Burst, 'target' | 'startedAt' | 'rate'>;

// A gap, or a change of direction, is a new gesture: the ramp restarts so
// reversing out of a fast scrub is immediately precise again.
function isRepeat(run: Burst, { dir, press, now }: Press): boolean {
  return press === 'hold' && run.dir === dir && now - run.lastAt <= REPEAT_MS;
}

function ramp(run: Burst, { dir, now }: Press): Step {
  const heldS = (now - run.startedAt) / 1000;
  const speed = Math.min(HOLD_MAX, HOLD_BASE * HOLD_GROWTH ** heldS);
  const tickS = Math.min(MAX_TICK_S, (now - run.lastAt) / 1000);
  return {
    target: run.target + dir * speed * tickS,
    startedAt: run.startedAt,
    rate: Math.max(1, Math.floor(speed / HOLD_BASE)),
  };
}

function within(target: number, dur: number): number {
  const ceiling = dur > 0 ? dur - 1 : Number.POSITIVE_INFINITY;
  return Math.max(0, Math.min(ceiling, target));
}

/** The burst once `press` is added to `run`: a tap moves it 10 s, a held key
 *  ramps, and a first press starts it from the playhead. */
export function nextBurst(run: Burst | null, press: Press): Burst {
  const { dir, now, cur, dur } = press;
  const from = run?.target ?? cur;
  const step =
    run && isRepeat(run, press)
      ? ramp(run, press)
      : { target: from + dir * TAP_STEP, startedAt: now, rate: 1 };
  return {
    ...step,
    target: within(step.target, dur),
    origin: run?.origin ?? cur,
    lastAt: now,
    dir,
  };
}
