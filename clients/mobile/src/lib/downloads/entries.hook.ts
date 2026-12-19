import { type RefObject, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { afterRemoval, claimUnowned, type DownloadAccount, isOwnedBy, withOwner } from './owners';
import { type DownloadEntry, deleteEntryFiles, readIndex, writeIndex } from './store';

export interface EntryIndex {
  entries: DownloadEntry[];
  everyone: DownloadEntry[];
  hasEntry: (itemId: string) => boolean;
  upsertEntry: (itemId: string, entry: DownloadEntry) => void;
  share: (itemId: string) => void;
  remove: (itemId: string) => Promise<void>;
  drop: (itemIds: readonly string[]) => Promise<void>;
}

type Commit = (next: DownloadEntry[]) => void;

function useStoredIndex(allRef: RefObject<DownloadEntry[]>, show: (all: DownloadEntry[]) => void) {
  // The index is readable without a session, so downloaded titles show up even
  // when the app launches offline; reconciliation waits for the client.
  useEffect(() => {
    void (async () => {
      const stored = await readIndex();
      // A fast adoption may have committed an entry already; never clobber it.
      if (allRef.current.length === 0) {
        allRef.current = stored;
        show(stored);
      }
    })();
  }, [allRef, show]);
}

function useClaimUnowned(all: DownloadEntry[], account: DownloadAccount | null, commit: Commit) {
  useEffect(() => {
    const claimed = claimUnowned(all, account);
    if (claimed) {
      commit(claimed);
    }
  }, [all, account, commit]);
}

function useOwnership(
  allRef: RefObject<DownloadEntry[]>,
  account: DownloadAccount | null,
  commit: Commit,
) {
  const share = useCallback(
    (itemId: string) => {
      if (account) {
        commit(allRef.current.map((e) => (e.itemId === itemId ? withOwner(e, account) : e)));
      }
    },
    [account, allRef, commit],
  );

  const remove = useCallback(
    async (itemId: string) => {
      const { next, orphan } = afterRemoval(allRef.current, itemId, account);
      commit(next);
      if (orphan) {
        await deleteEntryFiles(orphan);
      }
    },
    [account, allRef, commit],
  );

  return { share, remove };
}

function useDrop(allRef: RefObject<DownloadEntry[]>, commit: Commit) {
  return useCallback(
    async (itemIds: readonly string[]) => {
      const gone = allRef.current.filter((e) => itemIds.includes(e.itemId));
      commit(allRef.current.filter((e) => !itemIds.includes(e.itemId)));
      await Promise.all(gone.map((e) => deleteEntryFiles(e)));
    },
    [allRef, commit],
  );
}

/** The downloads on the phone, `everyone`'s, of which `entries` are the
 *  signed-in account's. `hasEntry` answers for every account: one file serves
 *  each owner. `drop` deletes downloads for all their owners. */
export function useEntries(account: DownloadAccount | null): EntryIndex {
  const [all, setAll] = useState<DownloadEntry[]>([]);
  // Mirrors `all` for the handlers, keeping persistence out of the state
  // updater: a reducer that also writes files runs twice under StrictMode.
  const allRef = useRef<DownloadEntry[]>([]);

  const commit = useCallback((next: DownloadEntry[]) => {
    allRef.current = next;
    setAll(next);
    void writeIndex(next);
  }, []);

  useStoredIndex(allRef, setAll);
  useClaimUnowned(all, account, commit);
  const { share, remove } = useOwnership(allRef, account, commit);
  const drop = useDrop(allRef, commit);

  const entries = useMemo(
    () => (account ? all.filter((e) => isOwnedBy(e, account)) : []),
    [all, account],
  );

  const hasEntry = useCallback(
    (itemId: string) => allRef.current.some((e) => e.itemId === itemId),
    [],
  );

  const upsertEntry = useCallback(
    (itemId: string, entry: DownloadEntry) => {
      const owned = account ? withOwner(entry, account) : entry;
      commit([...allRef.current.filter((e) => e.itemId !== itemId), owned]);
    },
    [account, commit],
  );

  return { entries, everyone: all, hasEntry, upsertEntry, share, remove, drop };
}
