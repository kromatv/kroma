import type { MediaItem } from '@kromatv/client/media';
import { sourceBytes } from '../smaller/picture';
import type { DownloadEntry } from '../store';

/** What is on the phone, and which titles it took by itself. */
export interface OnPhone {
  entries: readonly DownloadEntry[];
  taken: readonly string[];
}

/** What the phone changes to hold the titles ahead: those to `take`, those to
 * `drop`, and all it has taken by itself once that is done. */
export interface AheadPlan {
  take: MediaItem[];
  drop: DownloadEntry[];
  taken: string[];
}

/** Fits the first of `titles` in `room` bytes. A title downloaded by hand is
 * left alone and takes none of the room, and one deleted by hand stays away for
 * as long as it is among them. A title counts for the size of its original, on
 * the phone or not, so two plans of the same titles agree. */
export function planAhead(
  titles: readonly MediaItem[],
  { entries, taken }: OnPhone,
  room: number,
): AheadPlan {
  const here = new Set(entries.map(({ itemId }) => itemId));
  const own = new Set(taken);
  const kept: MediaItem[] = [];
  let left = room;
  for (const item of titles) {
    const bytes = sourceBytes(item);
    if (here.has(item.id) === own.has(item.id) && bytes && bytes <= left) {
      left -= bytes;
      kept.push(item);
    }
  }

  const keeps = new Set<string>(kept.map(({ id }) => id));
  const named = new Set<string>(titles.map(({ id }) => id));
  const deleted = taken.filter((id) => !here.has(id) && named.has(id));
  return {
    take: kept.filter(({ id }) => !here.has(id)),
    drop: entries.filter(({ itemId }) => own.has(itemId) && !keeps.has(itemId)),
    taken: [...keeps, ...deleted],
  };
}
