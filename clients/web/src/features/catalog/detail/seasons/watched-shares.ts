import type { ItemId, ProgressEntry } from '@kromatv/client/media';

const WHOLE = 100;

function shareOf({ positionMs, durationMs }: ProgressEntry): number | null {
  const length = durationMs ?? 0;
  if (length <= 0 || positionMs <= 0) {
    return null;
  }
  return Math.min(WHOLE, Math.round((positionMs / length) * WHOLE));
}

/** How much of each title was watched, out of 100. One never started, or whose
 * length is unknown, is left out. */
export function watchedShares(entries: readonly ProgressEntry[]): ReadonlyMap<ItemId, number> {
  const shares = new Map<ItemId, number>();
  for (const entry of entries) {
    const share = shareOf(entry);
    if (share !== null) {
      shares.set(entry.itemId, share);
    }
  }
  return shares;
}
