/** What stands in for a figure the server has not measured yet. */
export const NOT_MEASURED = '…';

/** How full a disk is, in whole percent; 0 for a disk of no size. */
export function percentUsed(usage: { usedBytes: number; totalBytes: number }): number {
  if (!usage.totalBytes) {
    return 0;
  }
  return Math.round((usage.usedBytes / usage.totalBytes) * 100);
}
