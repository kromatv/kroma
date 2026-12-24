// The geometry behind <Chart>: pure maths, no React and no SVG, so the scales
// are unit-tested rather than eyeballed. Every function here is total - empty,
// single-point and flat data all produce a drawable box rather than a NaN.

/** One sample. A series reads its own field off it; anything not a finite
 *  number is a gap. */
export type ChartPoint = Record<string, number | string | null | undefined>;

/** The value range a plot is drawn against. `max` is always greater than
 *  `min`, which is what makes every division below safe. */
export interface ChartDomain {
  min: number;
  max: number;
}

export interface ChartBox {
  width: number;
  height: number;
}

export interface DomainOptions {
  min?: number;
  max?: number;
  /** Pull 0 into the range, for a mark measured from a baseline. */
  baseline?: boolean;
}

export interface ChartLabelSpot {
  start: number;
  align: 'flex-start' | 'center' | 'flex-end';
}

export interface ChartBand {
  x: number;
  width: number;
}

/** The share of a band one bar occupies; the rest is the gap between them. */
const BAR_FILL = 0.62;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }
  return Math.min(Math.max(value, 0), 1);
}

/** A point's value for one series, or null where there is nothing to draw. */
export function valueFor(point: ChartPoint | undefined, series: string): number | null {
  const raw = point?.[series];
  return typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
}

/** The column one series contributes, in point order. */
export function columnOf(data: readonly ChartPoint[], series: string): (number | null)[] {
  return data.map((point) => valueFor(point, series));
}

/**
 * The range every series in one chart shares, so two series are read against
 * each other rather than each against its own scale.
 *
 * `min`/`max` win outright, and an inverted pair is widened rather than
 * rejected. Otherwise a flat run is opened out: to `0..1` when it sits on zero
 * or is measured from a baseline, and symmetrically by 1 when it does not, so a
 * dead metric draws along the floor instead of dividing by zero.
 */
export function domainOf(
  columns: readonly (readonly (number | null)[])[],
  options: Readonly<DomainOptions> = {},
): ChartDomain {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const column of columns) {
    for (const value of column) {
      if (value === null) {
        continue;
      }
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
  }
  if (options.baseline) {
    min = Math.min(min, 0);
    max = Math.max(max, 0);
  }
  const spread = widened({ min, max }, Boolean(options.baseline));
  return stated(spread, options);
}

// A domain with no width cannot be divided by. Nothing finite seen at all reads
// as 0..1; a flat run opens around the value it rests at, or up from the floor
// where the floor is part of the reading.
function widened(at: ChartDomain, baseline: boolean): ChartDomain {
  if (!Number.isFinite(at.min) || !Number.isFinite(at.max)) {
    return { min: 0, max: 1 };
  }
  if (at.min !== at.max) {
    return at;
  }
  if (baseline || at.min === 0) {
    const min = Math.min(at.min, 0);
    return { min, max: Math.max(at.max, min + 1) };
  }
  return { min: at.min - 1, max: at.max + 1 };
}

// What the caller asked for wins over what the data says, and the result is
// still a range rather than a point.
function stated(at: ChartDomain, options: Readonly<DomainOptions>): ChartDomain {
  const min = options.min !== undefined && Number.isFinite(options.min) ? options.min : at.min;
  const max = options.max !== undefined && Number.isFinite(options.max) ? options.max : at.max;
  return { min, max: max <= min ? min + 1 : max };
}

/** Sample index to x, first sample on the left edge and last on the right. A
 *  lone sample sits in the middle, where a division would otherwise be by zero. */
export function xAt(index: number, count: number, width: number): number {
  if (count <= 1) {
    return width / 2;
  }
  return (index / (count - 1)) * width;
}

/** Where a label of width `room` centred on `x` sits inside a plot `width`
 *  wide, and how its words align: centred, or held against the edge it would
 *  have run past, so the first and the last labels are never cut. */
export function labelSpot(x: number, width: number, room: number): ChartLabelSpot {
  const start = x - room / 2;
  const last = Math.max(0, width - room);
  if (start < 0) {
    return { start: 0, align: 'flex-start' };
  }
  if (start > last) {
    return { start: last, align: 'flex-end' };
  }
  return { start, align: 'center' };
}

/** Where each label of an axis sits, given its sample's x in order: newest
 *  first, a label is kept only where it clears the one after it, so a label
 *  held in from the edge never lands on its neighbour. */
export function spreadLabels(
  xs: readonly number[],
  width: number,
  room: number,
): (ChartLabelSpot | null)[] {
  const spots: (ChartLabelSpot | null)[] = xs.map(() => null);
  let edge = Number.POSITIVE_INFINITY;
  for (let at = xs.length - 1; at >= 0; at -= 1) {
    const spot = labelSpot(xs[at] ?? 0, width, room);
    if (spot.start + room <= edge) {
      spots[at] = spot;
      edge = spot.start;
    }
  }
  return spots;
}

/** The slice of the plot one sample owns, and the bar drawn inside it. */
export function bandAt(index: number, count: number, width: number): ChartBand {
  if (count <= 0) {
    return { x: 0, width };
  }
  const slot = width / count;
  const bar = Math.max(1, slot * BAR_FILL);
  return { x: slot * index + (slot - bar) / 2, width: bar };
}

/** Value to y. Larger values sit higher, which is why this inverts; a value
 *  outside an explicit domain is clamped to the edge rather than drawn off it. */
export function yAt(value: number, domain: ChartDomain, box: ChartBox): number {
  const span = domain.max - domain.min;
  return (1 - clamp01((value - domain.min) / span)) * box.height;
}

/** The level a baselined mark is measured from: zero, or the nearer edge of a
 *  domain that does not contain it. */
export function baselineOf(domain: ChartDomain): number {
  return Math.min(Math.max(0, domain.min), domain.max);
}

/** Quantise to 0.1px: finer is invisible at this size, and the shorter `d` is
 *  what crosses into the renderer on every repaint. */
export function px(value: number): number {
  return Math.round(value * 10) / 10;
}

/** `count` evenly spaced levels across the domain, both ends included. */
export function ticksOf(domain: ChartDomain, count: number): number[] {
  if (count < 2) {
    return [domain.min];
  }
  const span = domain.max - domain.min;
  return Array.from({ length: count }, (_, at) => domain.min + (span * at) / (count - 1));
}

/** Which sample an x lands on, for the cursor. Null where there is nothing to
 *  land on. `band` picks the slice a bar owns rather than the nearest point. */
export function indexAtX(x: number, count: number, width: number, band = false): number | null {
  if (count <= 0 || width <= 0) {
    return null;
  }
  const ratio = clamp01(x / width);
  if (band) {
    return Math.min(count - 1, Math.floor(ratio * count));
  }
  return Math.round(ratio * (count - 1));
}

export interface BarBox {
  x: number;
  width: number;
  y: number;
  height: number;
}

/** The part of a bar one segment covers: its top edge and its height, in px. */
export interface BarSpan {
  y: number;
  height: number;
}

/**
 * One segment of a bar as a path: the slice `span` cuts out of `stack`, the
 * box the whole stack fills, with the stack's four corners rounded by `radius`.
 *
 * The radius belongs to the STACK and not to the segment: a join between two
 * segments that both rounded would pinch, showing the ground through the notch
 * and reading as two bars that happen to touch. A segment thinner than the
 * radius draws only the part of the curve it covers and the one beside it draws
 * the rest, so a sliver on the end of a stack never squares it off. A radius
 * larger than the stack can hold is clamped rather than allowed to deform it.
 */
export function barPath(stack: Readonly<BarBox>, span: Readonly<BarSpan>, radius: number): string {
  const r = Math.max(0, Math.min(radius, stack.width / 2, stack.height / 2));
  const head = stack.y + r;
  const neck = stack.y + stack.height - r;
  const from = Math.max(span.y, stack.y);
  const to = Math.min(span.y + span.height, stack.y + stack.height);
  if (to <= from) {
    return '';
  }

  const inset = (y: number) => {
    const depth = Math.max(head - y, y - neck, 0);
    return r - Math.sqrt(Math.max(0, r * r - depth * depth));
  };
  const left = (y: number) => stack.x + inset(y);
  const right = (y: number) => stack.x + stack.width - inset(y);
  const point = (edge: (y: number) => number, y: number) => `${px(edge(y))} ${px(y)}`;
  const arc = `A${px(r)} ${px(r)} 0 0 1 `;
  const side = (edge: (y: number) => number, start: number, stops: readonly number[]) => {
    let d = '';
    let last = start;
    for (const y of stops) {
      const middle = (last + y) / 2;
      d += (middle < head || middle > neck ? arc : 'L') + point(edge, y);
      last = y;
    }
    return d;
  };
  const bends = [head, neck].filter((y) => y > from && y < to);

  return (
    `M${point(left, from)}L${point(right, from)}${side(right, from, [...bends, to])}` +
    `L${point(left, to)}${side(left, to, [from, ...bends].reverse())}Z`
  );
}

/**
 * Where each bar in a stack starts, given the columns declared before it.
 * Values are summed as drawn, so a gap contributes nothing and does not sink
 * the bars above it.
 */
export function stackBase(below: readonly (readonly (number | null)[])[], count: number): number[] {
  return Array.from({ length: count }, (_, at) =>
    below.reduce((sum, column) => sum + (column[at] ?? 0), 0),
  );
}

/** Where one sample sits along the plot: at the middle of its slice on a `band`
 *  plot, and at its own x on any other. */
export function sampleX(
  { band, count, plot }: { band: boolean; count: number; plot: ChartBox },
  index: number,
): number {
  if (!band) {
    return xAt(index, count, plot.width);
  }
  const bar = bandAt(index, count, plot.width);
  return bar.x + bar.width / 2;
}
