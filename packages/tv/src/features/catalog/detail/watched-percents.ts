import type { ItemId, ProgressEntry } from '@kromatv/client/media';

const WHOLE = 100;

function percentOf({ itemId, positionMs, durationMs }: ProgressEntry): [ItemId, number][] {
  const length = durationMs ?? 0;
  const underWay = length > 0 && positionMs > 0;
  return underWay ? [[itemId, Math.min(WHOLE, Math.round((positionMs / length) * WHOLE))]] : [];
}

/** The share watched of every title under way, in whole percents. One never started, or whose
 * length the server does not know, is left out. */
export function watchedPercents(entries: readonly ProgressEntry[]): ReadonlyMap<ItemId, number> {
  return new Map(entries.flatMap(percentOf));
}
