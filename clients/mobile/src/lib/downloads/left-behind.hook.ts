import { useCallback, useMemo } from 'react';
import { useSession } from '#mobile/lib/session';
import type { MobileAccount } from '#mobile/lib/storage';
import { useDownloads } from './downloads';
import { leftBehind } from './owners';
import type { DownloadEntry, DownloadOwner } from './store';

/** The downloads of accounts signed out of this phone, and their removal. */
export interface LeftBehind {
  entries: DownloadEntry[];
  bytes: number;
  drop: () => Promise<void>;
}

const ownerOf = (account: MobileAccount): DownloadOwner => ({
  serverUrl: account.serverUrl,
  userId: account.user.id,
});

/** The downloads no account remembered on this phone owns: no screen shows
 *  them until their account signs in here again. */
export function useLeftBehind(): LeftBehind {
  const { everyone, drop } = useDownloads();
  const { accounts } = useSession();
  const entries = useMemo(
    () => (accounts.length > 0 ? leftBehind(everyone, accounts.map(ownerOf)) : []),
    [everyone, accounts],
  );
  const dropAll = useCallback(() => drop(entries.map((entry) => entry.itemId)), [drop, entries]);
  const bytes = entries.reduce((sum, entry) => sum + entry.sizeBytes, 0);
  return { entries, bytes, drop: dropAll };
}
