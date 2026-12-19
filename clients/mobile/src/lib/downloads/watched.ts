import type { DownloadEntry } from './store';

/** The downloads whose title is among `watched`, the account's watched ids. */
export function watchedEntries(
  entries: readonly DownloadEntry[],
  watched: readonly string[],
): DownloadEntry[] {
  const seen = new Set(watched);
  return entries.filter(({ itemId }) => seen.has(itemId));
}

/** What `entries` take on the phone, in bytes. */
export function entriesBytes(entries: readonly DownloadEntry[]): number {
  return entries.reduce((sum, { sizeBytes }) => sum + sizeBytes, 0);
}

/** Removes `entries` one after the other: each removal rewrites the index. */
export async function removeEach(
  entries: readonly DownloadEntry[],
  remove: (itemId: string) => Promise<void>,
): Promise<void> {
  await entries.reduce<Promise<void>>(
    (done, { itemId }) => done.then(() => remove(itemId)),
    Promise.resolve(),
  );
}

/** The downloads to offer for deletion on arriving with `clear=watched`, once
 *  there are some; null otherwise. */
export function clearOnArrival(
  clear: string | string[] | undefined,
  found: DownloadEntry[],
): DownloadEntry[] | null {
  return clear === 'watched' && found.length > 0 ? found : null;
}
