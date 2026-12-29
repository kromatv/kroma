import type { ItemId, ProgressEntry } from '@kromatv/client/media';

/** How much of an episode the viewer has seen, from 0 to 1. */
export type SeenShare = (id: ItemId) => number;

const partOf = ({ positionMs, durationMs }: ProgressEntry): number =>
  durationMs ? Math.min(positionMs / durationMs, 1) : 0;

/** The {@link SeenShare} of a viewer who marked `watched` seen and left off at `progress`. */
export function seenShare(
  progress: readonly ProgressEntry[],
  watched: readonly ItemId[],
): SeenShare {
  const shares = new Map(progress.map((entry) => [entry.itemId, partOf(entry)]));
  for (const id of watched) {
    shares.set(id, 1);
  }
  return (id) => shares.get(id) ?? 0;
}
