/** A stretch of time, in seconds since 1970. */
export interface Span {
  from: number;
  to: number;
}

/** The same time with no two spans that touch, in order. */
export function joined(spans: readonly Span[]): Span[] {
  const whole: Span[] = [];
  for (const { from, to } of [...spans].sort((a, b) => a.from - b.from)) {
    const last = whole.at(-1);
    if (last && from <= last.to) {
      last.to = Math.max(last.to, to);
    } else if (to > from) {
      whole.push({ from, to });
    }
  }
  return whole;
}

/** The time that is in both. */
export function shared(some: readonly Span[], others: readonly Span[]): Span[] {
  return some.flatMap((one) =>
    others
      .map(({ from, to }) => ({ from: Math.max(one.from, from), to: Math.min(one.to, to) }))
      .filter(({ from, to }) => to > from),
  );
}

/** The time that is in the first and not in the second. */
export function without(some: readonly Span[], others: readonly Span[]): Span[] {
  return joined(others).reduce<Span[]>(
    (left, { from, to }) =>
      left.flatMap((one) =>
        [
          { from: one.from, to: Math.min(one.to, from) },
          { from: Math.max(one.from, to), to: one.to },
        ].filter((rest) => rest.to > rest.from),
      ),
    [...some],
  );
}

export const secondsOf = (spans: readonly Span[]) =>
  spans.reduce((sum, { from, to }) => sum + to - from, 0);
