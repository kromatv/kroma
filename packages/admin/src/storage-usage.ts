import type { CacheInfo } from '@kromatv/client/admin';

/** What the storage page shows until the server has answered. */
export const EMPTY_CACHE: CacheInfo = {
  dir: '-',
  bytes: 0,
  limit: '80 Go',
  transcodeBytes: 0,
  transcodeLimit: '20 Go',
  imagesBytes: 0,
  imagesCount: 0,
  enrichedItems: 0,
  enrichedShows: 0,
  embeddings: 0,
};

/** How full a disk is, in whole percent; 0 for a size not known yet. */
export function percentUsed(usage: { usedBytes: number; totalBytes: number } | null): number {
  if (!usage?.totalBytes) {
    return 0;
  }
  return Math.round((usage.usedBytes / usage.totalBytes) * 100);
}
