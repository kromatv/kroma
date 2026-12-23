// How a trace gets from one sample to the next, and the two shapes a mark draws
// from that: the open trace, and the same trace closed to the baseline.
//
// The smoothing is a monotone cubic (Fritsch-Carlson, ACM TOMS 1980) rather than
// a Catmull-Rom or a naive bezier, and that is the whole point: a Catmull-Rom
// overshoots, so a metric resting at 0.0 between two samples dips BELOW zero and
// the curve says something the data never did.

import { knotsOf, pairsOf, type Point } from './chart-knots';
import { baselineOf, type ChartBox, type ChartDomain, px, xAt, yAt } from './chart-scale';

/** The line drawn between two samples. */
export type ChartCurve = 'linear' | 'monotone' | 'step';

function runsOf(column: readonly (number | null)[], domain: ChartDomain, box: ChartBox): Point[][] {
  const runs: Point[][] = [];
  let run: Point[] = [];
  column.forEach((value, at) => {
    if (value === null) {
      run = [];
      return;
    }
    if (run.length === 0) {
      runs.push(run);
    }
    run.push({ x: xAt(at, column.length, box.width), y: yAt(value, domain, box) });
  });
  return runs;
}

const lineTo = (x: number, y: number) => `L${px(x)} ${px(y)}`;

function monotoneOf(points: readonly Point[]): string {
  return pairsOf(knotsOf(points))
    .map(([from, to]) => {
      const third = (to.x - from.x) / 3;
      const leave = from.y + from.slope * third;
      const enter = to.y - to.slope * third;
      return `C${px(from.x + third)} ${px(leave)},${px(to.x - third)} ${px(enter)},${px(to.x)} ${px(to.y)}`;
    })
    .join('');
}

function stepOf(points: readonly Point[]): string {
  return pairsOf(points)
    .map(([from, to]) => lineTo(to.x, from.y) + lineTo(to.x, to.y))
    .join('');
}

function linearOf(points: readonly Point[]): string {
  return points
    .slice(1)
    .map(({ x, y }) => lineTo(x, y))
    .join('');
}

const DRAW: Record<ChartCurve, (points: readonly Point[]) => string> = {
  linear: linearOf,
  monotone: monotoneOf,
  step: stepOf,
};

/** One unbroken run as a path. A run of one closes onto itself, which a round
 *  linecap draws as the dot the sample is. */
export function curveOf(points: readonly Point[], curve: ChartCurve): string {
  const [first] = points;
  if (!first) {
    return '';
  }
  const start = `M${px(first.x)} ${px(first.y)}`;
  return start + (points.length === 1 ? lineTo(first.x, first.y) : DRAW[curve](points));
}

/** `d` for the open trace of one series. Empty where nothing is finite; a run
 *  broken by a gap continues as a new subpath rather than jumping the hole. */
export function linePath(
  column: readonly (number | null)[],
  domain: ChartDomain,
  box: ChartBox,
  curve: ChartCurve = 'linear',
): string {
  return runsOf(column, domain, box)
    .map((run) => curveOf(run, curve))
    .join('');
}

/** `d` for the same trace closed down to the baseline, one filled shape per
 *  unbroken run. */
export function areaPath(
  column: readonly (number | null)[],
  domain: ChartDomain,
  box: ChartBox,
  curve: ChartCurve = 'linear',
): string {
  const floor = yAt(baselineOf(domain), domain, box);
  return runsOf(column, domain, box)
    .map((run) => {
      const xs = run.map(({ x }) => x);
      const under = lineTo(Math.max(...xs), floor) + lineTo(Math.min(...xs), floor);
      return `${curveOf(run, curve)}${under}Z`;
    })
    .join('');
}
