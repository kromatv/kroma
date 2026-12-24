import type { ItemId } from '@kromatv/client/media';
import { useCallback, useState } from 'react';

interface FailedTracks {
  itemId: ItemId;
  indices: ReadonlySet<number>;
}

const NONE: ReadonlySet<number> = new Set();

const failedOf = (failed: FailedTracks | null, itemId: ItemId) =>
  failed?.itemId === itemId ? failed.indices : NONE;

/** The tracks of an item that could not be read, forgotten once another item plays. */
export function useFailedTracks(itemId: ItemId) {
  const [failed, setFailed] = useState<FailedTracks | null>(null);
  const fail = useCallback(
    (index: number) =>
      setFailed((held) => ({ itemId, indices: new Set(failedOf(held, itemId)).add(index) })),
    [itemId],
  );
  return { failed: failedOf(failed, itemId), fail };
}
