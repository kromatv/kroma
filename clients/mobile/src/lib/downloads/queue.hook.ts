import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { type EntryIndex, useEntries } from './entries.hook';
import { useLatePictures } from './late-pictures.hook';
import type { DownloadAccount } from './owners';
import type { PaceMeter } from './pace/pace-meter';
import { usePreparingIds } from './preparing.hook';
import type { QueueBoard } from './queue-board';
import { useQueueBoard } from './queue-board.hook';
import { cancelTransfer, pauseTransfer, resumeTransfer } from './queue-controls';
import { useQueuePump } from './queue-pump.hook';
import type { QueueRig } from './queue-transfer';
import { reconcileTransfers } from './reconcile';
import type { HeldTitles } from './smaller/held.hook';
import type { DownloadEntry } from './store';

export interface TransferQueue {
  entries: DownloadEntry[];
  everyone: DownloadEntry[];
  active: Record<string, number>;
  pausedIds: string[];
  preparingIds: string[];
  queuedIds: string[];
  activeItems: Map<string, MediaItem>;
  pace: PaceMeter;
  loaded: boolean;
  canDownload: (item: MediaItem) => boolean;
  holds: (itemId: string) => boolean;
  start: (item: MediaItem) => void;
  pause: (itemId: string) => void;
  resume: (itemId: string) => void;
  cancel: (itemId: string) => void;
  remove: (itemId: string) => Promise<void>;
  drop: (itemIds: readonly string[]) => Promise<void>;
}

const canDownload = (item: MediaItem) => item.files.length > 0 || Boolean(item.container);

function useControls(board: QueueBoard) {
  return useMemo(
    () => ({
      holds: (itemId: string) => board.holds(itemId),
      pause: (itemId: string) => pauseTransfer(board, itemId),
      resume: (itemId: string) => resumeTransfer(board, itemId),
      cancel: (itemId: string) => cancelTransfer(board, itemId),
    }),
    [board],
  );
}

interface StartParts extends Pick<EntryIndex, 'hasEntry' | 'share'> {
  board: QueueBoard;
  pump: () => void;
}

function useStart(client: KromaClient | null, { board, hasEntry, share, pump }: StartParts) {
  return useCallback(
    (item: MediaItem) => {
      if (!client || board.holds(item.id)) {
        return;
      }
      if (hasEntry(item.id)) {
        share(item.id);
        return;
      }
      board.remember(item);
      board.lineUp([...board.queue, item.id]);
      board.keepWanted();
      pump();
    },
    [client, board, hasEntry, share, pump],
  );
}

interface ReconcileParts extends Pick<EntryIndex, 'hasEntry'> {
  rig: QueueRig;
  start: (item: MediaItem) => void;
}

function useReconcileOnce(client: KromaClient | null, { rig, hasEntry, start }: ReconcileParts) {
  const reconciledRef = useRef(false);
  useEffect(() => {
    if (!client || reconciledRef.current) {
      return;
    }
    reconciledRef.current = true;
    void reconcileTransfers({ client, rig, hasEntry, start });
  }, [client, rig, hasEntry, start]);
}

/** The titles the phone downloads, one transfer at a time, over the platform's
 * downloader: a transfer outlives the app, and a launch takes it back. `titles`
 * are those it takes in their smaller version. */
export function useTransferQueue(
  client: KromaClient | null,
  { account, titles }: { account: DownloadAccount | null; titles: HeldTitles },
): TransferQueue {
  const { entries, everyone, loaded, ...index } = useEntries(account);
  const { hasEntry, upsertEntry, share, addPictures, remove, drop } = index;
  useLatePictures(client, { entries, loaded, addPictures });
  const { board, ...shown } = useQueueBoard();
  const { preparingIds, preparing, prepared } = usePreparingIds();
  const { rig, pump } = useQueuePump(client, { board, titles, upsertEntry, preparing, prepared });
  const start = useStart(client, { board, hasEntry, share, pump });
  useReconcileOnce(client, { rig, hasEntry, start });
  const controls = useControls(board);

  return {
    entries,
    everyone,
    ...shown,
    preparingIds,
    loaded,
    canDownload,
    start,
    ...controls,
    remove,
    drop,
  };
}
