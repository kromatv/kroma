import type { DownloadEntry } from '#mobile/lib/downloads';

/** Downloads that stand together: the episodes of one `show`, or, where it is
 *  null, the films and the shows with a single episode. */
export interface Shelf {
  key: string;
  show: string | null;
  entries: DownloadEntry[];
}

const SINGLES = 'singles';

function placeOf({ item }: DownloadEntry): number {
  return (item.season ?? 0) * 10_000 + (item.episode ?? 0);
}

function sorted(shelf: Shelf): Shelf {
  return shelf.show === null
    ? shelf
    : { ...shelf, entries: [...shelf.entries].sort((a, b) => placeOf(a) - placeOf(b)) };
}

/** What the phone holds, the last downloaded first: a shelf for each show it has
 *  several episodes of, in the order they are watched, and one for the rest. */
export function shelvesOf(entries: readonly DownloadEntry[]): Shelf[] {
  const shelves = new Map<string, Shelf>();
  for (const entry of [...entries].reverse()) {
    const { showId, showTitle } = entry.item;
    const several = entries.filter(({ item }) => showId && item.showId === showId).length > 1;
    const [key, show] = several && showId ? [showId, showTitle] : [SINGLES, null];
    const shelf = shelves.get(key) ?? { key, show, entries: [] };
    shelves.set(key, { ...shelf, entries: [...shelf.entries, entry] });
  }
  return [...shelves.values()].map(sorted);
}
