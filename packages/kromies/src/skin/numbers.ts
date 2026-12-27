/** Chance that falls the same way every time, so a Kromie has the same fur on every screen. */
export function numbers(seed: number): () => number {
  let last = seed;
  return () => {
    last = (last * 16807) % 2147483647;
    return last / 2147483647;
  };
}

/** The number at a place of a list that is known to go so far. */
export function numberAt(values: ArrayLike<number>, place: number): number {
  return values[place] ?? 0;
}

/** Mostly near 0, seldom further than 2. */
export function around(next: () => number): number {
  return (next() + next() + next() + next() - 2) * 1.73;
}
