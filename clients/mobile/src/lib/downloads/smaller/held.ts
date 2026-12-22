import { MediaItem } from '@kromatv/client/media';
import type { DeviceStore } from '@kromatv/ui/device-store';
import { z } from 'zod';

const HELD = 'kroma.downloads.smaller';

const HeldTitle = z.object({
  serverUrl: z.string(),
  userId: z.string(),
  item: MediaItem,
  made: z.boolean(),
});
/** A title an account asked for in its smaller size: the server has yet to make
 * its picture, or it is `made` and its transfer is in the queue. */
export type HeldTitle = z.infer<typeof HeldTitle>;

const HeldTitles = z.array(HeldTitle).catch([]);

function stored(store: DeviceStore | null): unknown {
  try {
    return JSON.parse(store?.getItem(HELD) ?? '[]');
  } catch {
    return null;
  }
}

const others = (store: DeviceStore | null, itemId: string) =>
  heldTitles(store).filter((title) => title.item.id !== itemId);

function keep(store: DeviceStore | null, titles: HeldTitle[]): void {
  if (titles.length > 0) {
    store?.setItem(HELD, JSON.stringify(titles));
  } else {
    store?.removeItem(HELD);
  }
}

/** The titles this phone downloads in their smaller size, the oldest ask first. */
export function heldTitles(store: DeviceStore | null): HeldTitle[] {
  return HeldTitles.parse(stored(store));
}

/** Whether `itemId` is downloaded in its smaller size. */
export function isHeld(store: DeviceStore | null, itemId: string): boolean {
  return heldTitles(store).some((title) => title.item.id === itemId);
}

/** Remembers `title`, in place of what was held for the same one. */
export function hold(store: DeviceStore | null, title: HeldTitle): void {
  keep(store, [...others(store, title.item.id), title]);
}

/** Forgets `itemId`, whose next download is a full one. */
export function letGo(store: DeviceStore | null, itemId: string): void {
  keep(store, others(store, itemId));
}
