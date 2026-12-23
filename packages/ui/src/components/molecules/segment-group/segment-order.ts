/** The segments a group walks: every value in the order it was written, and
 *  those nothing may land on. */
export interface SegmentOrder {
  order: readonly string[];
  off: ReadonlySet<string>;
}

/** Read off the segments' own props rather than off where they were laid out,
 *  so the arrows work on the first render. */
export function segmentOrder(
  segments: readonly { value: string; disabled?: boolean }[],
): SegmentOrder {
  return {
    order: segments.map(({ value }) => value),
    off: new Set(segments.filter(({ disabled }) => disabled).map(({ value }) => value)),
  };
}

/** The segment an arrow goes to from `from`, round the ends and over the ones
 *  that are off. None when `from` is not a segment, or is the only one left. */
export function nextSegment(
  { order, off }: SegmentOrder,
  from: string,
  delta: -1 | 1,
): string | undefined {
  const at = order.indexOf(from);
  if (at === -1) {
    return undefined;
  }
  const others = [...order.slice(at + 1), ...order.slice(0, at)];
  const ahead = delta === 1 ? others : others.reverse();
  return ahead.find((value) => !off.has(value));
}

/** The one segment Tab stops at: the selected one, else the first it can. */
export function tabStopOf({ order, off }: SegmentOrder, value: string): string | undefined {
  return order.includes(value) ? value : order.find((other) => !off.has(other));
}
