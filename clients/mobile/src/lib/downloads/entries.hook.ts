import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import { onceReadable } from '#mobile/lib/once-readable';
import { useOnScreen } from '#mobile/lib/on-screen.hook';
import { leaveOutOfBackup } from '../../../modules/phone-backup';
import { packAll } from './kmov/pack-all';
import { afterRemoval, claimUnowned, type DownloadAccount, isOwnedBy, withOwner } from './owners';
import {
  type DownloadEntry,
  deletedOutside,
  deleteEntryFiles,
  filesOf,
  readIndex,
  writeIndex,
} from './store';

export interface EntryIndex {
  entries: DownloadEntry[];
  everyone: DownloadEntry[];
  loaded: boolean;
  hasEntry: (itemId: string) => boolean;
  upsertEntry: (itemId: string, entry: DownloadEntry) => void;
  share: (itemId: string) => void;
  addPictures: (itemId: string, pictures: Pick<DownloadEntry, 'storyboard' | 'posterPath'>) => void;
  remove: (itemId: string) => Promise<void>;
  drop: (itemIds: readonly string[]) => Promise<void>;
}

type Commit = (next: DownloadEntry[]) => void;

function withEarlier(stored: DownloadEntry[], committed: DownloadEntry[]): DownloadEntry[] {
  const known = new Set(committed.map(({ itemId }) => itemId));
  return [...stored.filter(({ itemId }) => !known.has(itemId)), ...committed];
}

interface Shelf {
  allRef: RefObject<DownloadEntry[]>;
  readRef: RefObject<boolean>;
  show: (all: DownloadEntry[]) => void;
  commit: Commit;
}

function useStoredIndex({ allRef, readRef, show, commit }: Shelf): boolean {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    void (async () => {
      const stored = (await onceReadable(readIndex)) ?? [];
      readRef.current = true;
      // An adoption may have committed an entry already.
      if (allRef.current.length === 0) {
        allRef.current = stored;
        show(stored);
      } else {
        commit(withEarlier(stored, allRef.current));
      }
      setLoaded(true);
    })();
  }, [allRef, readRef, show, commit]);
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

function useAddPictures(allRef: RefObject<DownloadEntry[]>, commit: Commit) {
  return useCallback<EntryIndex['addPictures']>(
    (itemId, pictures) =>
      commit(allRef.current.map((e) => (e.itemId === itemId ? { ...e, ...pictures } : e))),
    [allRef, commit],
  );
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

function useDeletedOutside(allRef: RefObject<DownloadEntry[]>, drop: EntryIndex['drop']) {
  const onScreen = useOnScreen();
  useEffect(() => {
    if (!onScreen) {
      return;
    }
    void deletedOutside(allRef.current).then((ids) => (ids.length > 0 ? drop(ids) : undefined));
  }, [allRef, drop, onScreen]);
}

function useLeftOutOfBackup(all: DownloadEntry[]) {
  useEffect(() => {
    if (all.length > 0) {
      void leaveOutOfBackup(all.flatMap(filesOf));
    }
  }, [all]);
}

/** The downloads on the phone, `everyone`'s, of which `entries` are the
 *  signed-in account's, once the disk was read (`loaded`). `hasEntry` answers for
 *  every account: one file serves each owner. `drop` deletes downloads for all
 *  their owners. One whose video the person deleted in the phone's own settings
 *  goes when the app comes back on screen. Each video that is a `.kmov` is given
 *  what goes with the film. The phone's backup holds none of their
 *  files, which it would only make larger: the server still has them. */
export function useEntries(account: DownloadAccount | null): EntryIndex {
  const [all, setAll] = useState<DownloadEntry[]>([]);
  // A state updater runs twice under StrictMode, so what writes files reads this instead.
  const allRef = useRef<DownloadEntry[]>([]);
  const readRef = useRef(false);

  const commit = useCallback((next: DownloadEntry[]) => {
    allRef.current = next;
    setAll(next);
    // Written before the index was read, it would replace every download in it.
    if (readRef.current) {
      void writeIndex(next);
    }
  }, []);

  const loaded = useStoredIndex({ allRef, readRef, show: setAll, commit });
  useLeftOutOfBackup(all);
  useClaimUnowned(all, account, commit);
  useEffect(() => void packAll(all), [all]);
  const edits = {
    ...useOwnership(allRef, account, commit),
    addPictures: useAddPictures(allRef, commit),
    drop: useDrop(allRef, commit),
  };
  useDeletedOutside(allRef, edits.drop);

  const entries = account ? all.filter((e) => isOwnedBy(e, account)) : [];

  const hasEntry = (itemId: string) => allRef.current.some((e) => e.itemId === itemId);

  const upsertEntry = (itemId: string, entry: DownloadEntry) => {
    const owned = account ? withOwner(entry, account) : entry;
    commit([...allRef.current.filter((e) => e.itemId !== itemId), owned]);
  };

  return { entries, everyone: all, loaded, hasEntry, upsertEntry, ...edits };
}
