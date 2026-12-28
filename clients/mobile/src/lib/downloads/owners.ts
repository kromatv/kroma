import { sameProfile } from '#mobile/lib/same-profile';
import type { DownloadEntry, DownloadOwner } from './store';

/** The signed-in account the downloads screen and the player answer for. A
 *  Kids session never takes over a download that belongs to nobody. */
export interface DownloadAccount extends DownloadOwner {
  kids: boolean;
}

function ownerOf({ serverUrl, userId }: DownloadAccount): DownloadOwner {
  return { serverUrl, userId };
}

function ownersOf({ owners = [] }: DownloadEntry): DownloadOwner[] {
  return owners;
}

export function isOwnedBy(entry: DownloadEntry, account: DownloadOwner): boolean {
  return ownersOf(entry).some((owner) => sameProfile(owner, account));
}

export function withOwner(entry: DownloadEntry, account: DownloadAccount): DownloadEntry {
  if (isOwnedBy(entry, account)) {
    return entry;
  }
  return { ...entry, owners: [...ownersOf(entry), ownerOf(account)] };
}

function withoutOwner(entry: DownloadEntry, account: DownloadAccount): DownloadEntry {
  return { ...entry, owners: ownersOf(entry).filter((owner) => !sameProfile(owner, account)) };
}

export interface Removal {
  next: DownloadEntry[];
  orphan: DownloadEntry | null;
}

export function afterRemoval(
  entries: DownloadEntry[],
  itemId: string,
  account: DownloadAccount | null,
): Removal {
  const entry = entries.find((e) => e.itemId === itemId);
  const others = entries.filter((e) => e.itemId !== itemId);
  if (!entry) {
    return { next: others, orphan: null };
  }
  const kept = account ? withoutOwner(entry, account) : null;
  if (kept?.owners?.length) {
    return { next: [...others, kept], orphan: null };
  }
  return { next: others, orphan: entry };
}

/** The downloads every owner of which is gone from `remembered`: accounts
 *  signed out of this phone, whose titles no screen shows any more. */
export function leftBehind(
  entries: DownloadEntry[],
  remembered: readonly DownloadOwner[],
): DownloadEntry[] {
  return entries.filter(
    (entry) =>
      entry.owners !== undefined &&
      !entry.owners.some((owner) => remembered.some((kept) => sameProfile(owner, kept))),
  );
}

/** Downloads made before they had owners go to the first account that is not
 *  a Kids session; `null` when there is nothing to hand over. */
export function claimUnowned(
  entries: DownloadEntry[],
  account: DownloadAccount | null,
): DownloadEntry[] | null {
  const unowned = entries.some((entry) => entry.owners === undefined);
  if (!account || account.kids || !unowned) {
    return null;
  }
  return entries.map((entry) => (entry.owners === undefined ? withOwner(entry, account) : entry));
}
