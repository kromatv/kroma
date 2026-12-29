/** One line moved one place up or down its list. */
export interface Move {
  from: number;
  by: -1 | 1;
}

/** `ids` with the one at `from` where its neighbour was. */
export function movedBy(ids: readonly string[], { from, by }: Move): string[] {
  const upper = Math.min(from, from + by);
  return [
    ...ids.slice(0, upper),
    ...ids.slice(upper + 1, upper + 2),
    ...ids.slice(upper, upper + 1),
    ...ids.slice(upper + 2),
  ];
}

/** `hidden` once `id` is `shown`, or no longer is. */
export function hiddenAfter(
  hidden: readonly string[],
  { id, shown }: Readonly<{ id: string; shown: boolean }>,
): string[] {
  const others = hidden.filter((other) => other !== id);
  return shown ? others : [...others, id];
}
