import { useMemo, useState } from 'react';
import type { Proposal } from './api.gen';

const NOTHING: ReadonlySet<string> = new Set();

export interface Selection {
  chosen: readonly Proposal[];
  has: (item: string) => boolean;
  /** Chooses every one of `items`, or none of them once all are chosen. */
  toggle: (items: readonly string[]) => void;
  /** Leaves `chosen` alone chosen among `items`. */
  replace: (items: readonly string[], chosen: readonly string[]) => void;
  clear: () => void;
}

function without(picked: ReadonlySet<string>, items: readonly string[]): string[] {
  return [...picked].filter((item) => !items.includes(item));
}

/** What an admin chose among `proposals`: a title that leaves the list leaves
 *  the choice. */
export function useSelection(proposals: readonly Proposal[]): Selection {
  const [picked, setPicked] = useState(NOTHING);
  const chosen = useMemo(
    () => proposals.filter(({ title }) => picked.has(title.item)),
    [proposals, picked],
  );
  const replace = (items: readonly string[], next: readonly string[]) =>
    setPicked((was) => new Set([...without(was, items), ...next]));
  return {
    chosen,
    has: (item) => picked.has(item),
    toggle: (items) => replace(items, items.every((item) => picked.has(item)) ? [] : items),
    replace,
    clear: () => setPicked(NOTHING),
  };
}
