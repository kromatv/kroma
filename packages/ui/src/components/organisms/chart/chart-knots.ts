export interface Point {
  x: number;
  y: number;
}

/** A sample, and the slope a monotone cubic leaves and enters it with. */
export interface Knot extends Point {
  slope: number;
}

interface Join {
  from: Knot;
  to: Knot;
  secant: number;
}

// Fritsch-Carlson's limit on how steep a tangent may be before the cubic it
// belongs to can leave the range of the two samples it joins.
const OVERSHOOT = 9;

/** Each item with the one after it, in order. */
export function pairsOf<T>(items: readonly T[]): (readonly [T, T])[] {
  const pairs: (readonly [T, T])[] = [];
  let before: T | undefined;
  for (const item of items) {
    if (before !== undefined) {
      pairs.push([before, item]);
    }
    before = item;
  }
  return pairs;
}

function secantOf(from: Point, to: Point): number {
  const run = to.x - from.x;
  return run === 0 ? 0 : (to.y - from.y) / run;
}

// A local peak or trough gets a flat tangent, or the curve rounds over the
// top of it and invents a value no sample reached.
const meanSlope = (before: number, after: number) =>
  before * after <= 0 ? 0 : (before + after) / 2;

function limitSlopes({ from, to, secant }: Join): void {
  if (secant === 0) {
    from.slope = 0;
    to.slope = 0;
    return;
  }
  const leave = from.slope / secant;
  const enter = to.slope / secant;
  const reach = leave * leave + enter * enter;
  if (reach > OVERSHOOT) {
    const scale = 3 / Math.sqrt(reach);
    from.slope = scale * leave * secant;
    to.slope = scale * enter * secant;
  }
}

/**
 * The samples with their Fritsch-Carlson tangents.
 *
 * Two properties earn them. A flat run gets zero tangents, so a series resting at
 * one value draws a straight line rather than rippling around it; and a run that
 * only rises has every tangent limited to three times the local secant, which is
 * exactly the condition under which the cubic stays inside the two samples it
 * joins.
 */
export function knotsOf(points: readonly Point[]): Knot[] {
  const knots = points.map(({ x, y }) => ({ x, y, slope: 0 }));
  const joins = pairsOf(knots).map(([from, to]) => ({ from, to, secant: secantOf(from, to) }));
  joins.forEach(({ from, to, secant }, at) => {
    if (at === 0) {
      from.slope = secant;
    }
    to.slope = meanSlope(secant, joins[at + 1]?.secant ?? secant);
  });
  joins.forEach(limitSlopes);
  return knots;
}
