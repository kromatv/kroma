import type { DeviceStore } from '@kromatv/ui/device-store';
import { z } from 'zod';
import type { DownloadOwner } from '../store';

const TAKEN = 'kroma.downloads.ahead';

const TakenTitle = z.object({ serverUrl: z.string(), userId: z.string(), itemId: z.string() });
/** A title the phone downloaded by itself, and the account it did it for. One
 * that is no longer on the phone was deleted by hand. */
export type TakenTitle = z.infer<typeof TakenTitle>;

const TakenTitles = z.array(TakenTitle).catch([]);

/** What the phone took by itself, for every account. */
export function everyTaken(store: DeviceStore | null): TakenTitle[] {
  try {
    return TakenTitles.parse(JSON.parse(store?.getItem(TAKEN) ?? '[]'));
  } catch {
    return [];
  }
}

const isOf = (title: TakenTitle, owner: DownloadOwner | null) =>
  title.serverUrl === owner?.serverUrl && title.userId === owner.userId;

/** The ids among `titles` that were taken for `owner`. */
export function takenFor(titles: readonly TakenTitle[], owner: DownloadOwner | null): string[] {
  return titles.filter((title) => isOf(title, owner)).map(({ itemId }) => itemId);
}

/** Remembers `itemIds` as all the phone took by itself for `owner`. */
export function keepTaken(
  store: DeviceStore | null,
  { serverUrl, userId }: DownloadOwner,
  itemIds: readonly string[],
): void {
  const others = everyTaken(store).filter((title) => !isOf(title, { serverUrl, userId }));
  const theirs = itemIds.map((itemId) => ({ serverUrl, userId, itemId }));
  store?.setItem(TAKEN, JSON.stringify([...others, ...theirs]));
}
