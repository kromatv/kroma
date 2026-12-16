import type { VpnBandwidthView } from './schemas';

export type BandwidthDirection = 'down' | 'up';

export interface BandwidthPoint {
  at: string;
  sealed: number;
  unsealed: number;
  bypass: number;
  [field: string]: number | string;
}

const COLUMNS = {
  down: ['sealedDown', 'unsealedDown', 'bypassDown'],
  up: ['sealedUp', 'unsealedUp', 'bypassUp'],
} as const satisfies Record<BandwidthDirection, readonly [string, string, string]>;

/**
 * One point per bucket, oldest first. `nameAt` is handed the unix second the
 * bucket opens on. A column the server sent short is read as zero rather than
 * dropping the bucket.
 */
export function bandwidthPoints(
  view: VpnBandwidthView,
  direction: BandwidthDirection,
  nameAt: (atSec: number) => string,
): BandwidthPoint[] {
  const [sealed, unsealed, bypass] = COLUMNS[direction];
  const buckets = view.series[sealed].length;
  const points: BandwidthPoint[] = [];
  for (let at = 0; at < buckets; at += 1) {
    points.push({
      at: nameAt(view.startedAt + at * view.stepSecs),
      sealed: view.series[sealed][at] ?? 0,
      unsealed: view.series[unsealed][at] ?? 0,
      bypass: view.series[bypass][at] ?? 0,
    });
  }
  return points;
}

/** The left scale of a bandwidth chart: where it tops out, and how many
 *  levels it labels, both ends included. */
export interface BandwidthScale {
  max: number | undefined;
  ticks: number;
}

const TICKS = 5;
const SMALLEST_STEP = 1024;

function stackTop(point: BandwidthPoint): number {
  return point.sealed + point.unsealed + point.bypass;
}

/**
 * A scale whose levels read as round sizes: each step is a power of two bytes,
 * never under 1 KiB, so no two labels round to the same figure. With no
 * traffic at all it is the zero line alone.
 */
export function bandwidthScale(points: readonly BandwidthPoint[]): BandwidthScale {
  const top = points.reduce((highest, point) => Math.max(highest, stackTop(point)), 0);
  if (top <= 0) {
    return { max: undefined, ticks: 1 };
  }
  const wanted = Math.max(top / (TICKS - 1), SMALLEST_STEP);
  const step = 2 ** Math.ceil(Math.log2(wanted));
  return { max: step * (TICKS - 1), ticks: TICKS };
}
