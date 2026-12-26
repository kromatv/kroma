/** The range a slider holds its values to, and the grain they move in. */
export interface SliderScale {
  readonly min: number;
  readonly max: number;
  readonly step: number;
}

function decimalsOf(value: number): number {
  const digits = String(value);
  const fraction = digits.replace(/(?:^-?\d+\.?)|(?:e.*)/g, '');
  return fraction.length + Number(digits.split('e-')[1] ?? 0);
}

/** `value` held inside the range and rounded to the nearest step from `min`. */
export function snap(value: number, { min, max, step }: SliderScale): number {
  const top = Math.max(min, max);
  const grain = step > 0 ? step : 1;
  const steps = Math.round((Math.min(Math.max(value, min), top) - min) / grain);
  const decimals = Math.max(decimalsOf(grain), decimalsOf(min));
  const snapped = Number((min + steps * grain).toFixed(decimals));
  return snapped > top ? snapped - grain : snapped;
}

export interface SliderState extends SliderScale {
  readonly value: readonly number[];
}

/** Each value snapped, in ascending order: what a slider draws whatever it was handed. */
export function placed(state: SliderState): readonly number[] {
  return state.value.map((value) => snap(value, state)).sort((a, b) => a - b);
}

export function sameValues(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((value, at) => value === b[at]);
}

/** The values with one thumb moved towards `to`, held between its neighbours so
 *  a range keeps its order. */
export function withThumbAt(state: SliderState, thumb: number, to: number): readonly number[] {
  const floor = state.value[thumb - 1] ?? state.min;
  const ceiling = state.value[thumb + 1] ?? state.max;
  const next = Math.min(Math.max(snap(to, state), floor), ceiling);
  return state.value.map((value, at) => (at === thumb ? next : value));
}

/** The values with one thumb moved by whole steps, upwards for a positive count. */
export function steppedBy(state: SliderState, thumb: number, steps: number): readonly number[] {
  const from = state.value[thumb];
  if (from === undefined) {
    return state.value;
  }
  return withThumbAt(state, thumb, from + steps * state.step);
}

/** The thumb a press at `to` moves: the nearest, and of two in one place the one
 *  that can move towards it. */
export function nearestThumb(values: readonly number[], to: number): number {
  let nearest = 0;
  let gap = Number.POSITIVE_INFINITY;
  for (const [at, value] of values.entries()) {
    const away = Math.abs(value - to);
    if (away < gap || (away === gap && to > value)) {
      nearest = at;
      gap = away;
    }
  }
  return nearest;
}

/** Where a value sits along the track: 0 at `min`, 1 at `max`. */
export function fractionOf(value: number, { min, max }: SliderScale): number {
  return max > min ? (value - min) / (max - min) : 0;
}

/** The value at a fraction of the track, before it is snapped. */
export function valueAt(fraction: number, { min, max }: SliderScale): number {
  return min + fraction * (max - min);
}
