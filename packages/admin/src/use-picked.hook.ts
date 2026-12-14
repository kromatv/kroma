import { useState } from 'react';

/** Rows picked by key, in the order they were picked, and the ways to change
 *  the pick. */
export interface Picked<T> {
  picked: ReadonlyMap<string, T>;
  toggle: (row: T) => void;
  add: (rows: readonly T[]) => void;
  clear: () => void;
}

function flipped<T>(previous: ReadonlyMap<string, T>, key: string, row: T): ReadonlyMap<string, T> {
  const next = new Map(previous);
  if (next.has(key)) {
    next.delete(key);
  } else {
    next.set(key, row);
  }
  return next;
}

/** A pick of rows, each known by `keyOf`. */
export function usePicked<T>(keyOf: (row: T) => string): Picked<T> {
  const [picked, setPicked] = useState<ReadonlyMap<string, T>>(() => new Map());
  return {
    picked,
    toggle: (row) => setPicked((previous) => flipped(previous, keyOf(row), row)),
    add: (rows) =>
      setPicked(
        (previous) => new Map([...previous, ...rows.map((row) => [keyOf(row), row] as const)]),
      ),
    clear: () => setPicked(new Map()),
  };
}
