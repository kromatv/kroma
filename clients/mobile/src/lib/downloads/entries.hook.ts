import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { afterRemoval, claimUnowned, type DownloadAccount, isOwnedBy, withOwner } from './owners';
import { type DownloadEntry, deleteEntryFiles, readIndex, writeIndex } from './store';

export interface EntryIndex {
  entries: DownloadEntry[];
  everyone: DownloadEntry[];
  loaded: boolean;
  hasEntry: (itemId: string) => boolean;
  upsertEntry: (itemId: string, entry: DownloadEntry) => void;
  share: (itemId: string) => void;
  remove: (itemId: string) => Promise<void>;
  drop: (itemIds: readonly string[]) => Promise<void>;
}

type Commit = (next: DownloadEntry[]) => void;

function useStoredIndex(
  allRef: RefObject<DownloadEntry[]>,
  show: (all: DownloadEntry[]) => void,
  commit: Commit,
): boolean {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    void (async () => {
      const stored = await readIndex();
      const adopted = allRef.current;
      if (adopted.length === 0) {
        allRef.current = stored;
        show(stored);
      } else {
        const ids = new Set(adopted.map((entry) => entry.itemId));
        commit([...stored.filter((entry) => !ids.has(entry.itemId)), ...adopted]);
      }
      setLoaded(true);
    })();
  }, [allRef, show, commit]);
  return loaded;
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
 *  signed-in account's, once the disk was read (`loaded`). `hasEntry` answers for
 *  every account: one file serves each owner. `drop` deletes downloads for all
 *  their owners. */
export function useEntries(account: DownloadAccount | null): EntryIndex {
  const [all, setAll] = useState<DownloadEntry[]>([]);
  // A state updater runs twice under StrictMode, so what writes files reads this instead.
  const allRef = useRef<DownloadEntry[]>([]);

  const commit = useCallback((next: DownloadEntry[]) => {
    allRef.current = next;
    setAll(next);
    void writeIndex(next);
  }, []);

  const loaded = useStoredIndex(allRef, setAll, commit);
  useClaimUnowned(all, account, commit);
  const { share, remove } = useOwnership(allRef, account, commit);
  const drop = useDrop(allRef, commit);

  const entries = account ? all.filter((e) => isOwnedBy(e, account)) : [];

  const hasEntry = (itemId: string) => allRef.current.some((e) => e.itemId === itemId);

  const upsertEntry = (itemId: string, entry: DownloadEntry) => {
    const owned = account ? withOwner(entry, account) : entry;
    commit([...allRef.current.filter((e) => e.itemId !== itemId), owned]);
  };

  return { entries, everyone: all, loaded, hasEntry, upsertEntry, share, remove, drop };
}
