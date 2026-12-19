import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import * as Network from 'expo-network';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { useDownloadOrder } from './download-order.hook';
import { useEntries } from './entries.hook';
import type { DownloadAccount } from './owners';
import { usePrepareAhead } from './prepare-ahead.hook';
import { usePreparingIds } from './preparing.hook';
import { reconcileTransfers } from './reconcile';
import { type DownloadEntry, writePaused, writeWanted } from './store';
import { runTransfer } from './transfer';
import {
  CANCELLED,
  type TransferHandle,
  type TransferHooks,
  TransferInterrupted,
} from './transfer-hooks';
import { useWakeKeeper } from './wake-keeper.hook';

// One transfer at a time: a season enqueued in bulk must not spawn a remux
// ffmpeg per episode on the server.
const MAX_CONCURRENT = 1;

export interface TransferQueue {
  entries: DownloadEntry[];
  everyone: DownloadEntry[];
  active: Record<string, number>;
  pausedIds: string[];
  preparingIds: string[];
  queuedIds: string[];
  activeItems: Map<string, MediaItem>;
  canDownload: (item: MediaItem) => boolean;
  start: (item: MediaItem) => void;
  pause: (itemId: string) => void;
  resume: (itemId: string) => void;
  cancel: (itemId: string) => void;
  remove: (itemId: string) => Promise<void>;
  drop: (itemIds: readonly string[]) => Promise<void>;
}

const UNKNOWN_PROGRESS = -1;
const shownProgress = (progress: number | null) => progress ?? UNKNOWN_PROGRESS;

export function useTransferQueue(
  client: KromaClient | null,
  account: DownloadAccount | null,
): TransferQueue {
  const t = useT();
  const { entries, everyone, hasEntry, upsertEntry, share, remove, drop } = useEntries(account);
  const [active, setActive] = useState<Record<string, number>>({});
  const [pausedIds, setPausedIds] = useState<string[]>([]);
  const { preparingIds, preparing, prepared } = usePreparingIds();
  const orderFor = useDownloadOrder();
  const askAhead = usePrepareAhead(client, orderFor);
  const wake = useWakeKeeper();
  const [queuedIds, setQueuedIds] = useState<string[]>([]);
  const runningRef = useRef<Set<string>>(new Set());
  const activeItemsRef = useRef<Map<string, MediaItem>>(new Map());
  const [activeItems, setActiveItems] = useState<Map<string, MediaItem>>(new Map());
  const pumpRef = useRef<(() => void) | null>(null);
  const handlesRef = useRef<Map<string, TransferHandle>>(new Map());
  const pausedRef = useRef<Set<string>>(new Set());
  const queueRef = useRef<string[]>([]);
  const cancelledRef = useRef<Set<string>>(new Set());
  const attemptsRef = useRef<Map<string, number>>(new Map());
  const retryTimersRef = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());

  const rememberItem = useCallback((item: MediaItem) => {
    activeItemsRef.current.set(item.id, item);
    setActiveItems(new Map(activeItemsRef.current));
  }, []);

  const forgetItem = useCallback((id: string) => {
    activeItemsRef.current.delete(id);
    setActiveItems(new Map(activeItemsRef.current));
  }, []);

  const syncQueue = useCallback((next: string[]) => {
    queueRef.current = next;
    setQueuedIds(next);
  }, []);

  const markPaused = useCallback((id: string, on: boolean) => {
    const next = new Set(pausedRef.current);
    if (on) {
      next.add(id);
    } else {
      next.delete(id);
    }
    pausedRef.current = next;
    setPausedIds([...next]);
    void writePaused([...next]);
  }, []);

  const persistWanted = useCallback(() => {
    const ids = [...runningRef.current, ...queueRef.current];
    void writeWanted(
      ids.flatMap((id) => {
        const item = activeItemsRef.current.get(id);
        return item ? [item] : [];
      }),
    );
  }, []);

  const trackProgress = useCallback((itemId: string, frac: number) => {
    setActive((a) => ({ ...a, [itemId]: frac }));
  }, []);

  // Remux makes every title downloadable; this only excludes items with no file.
  const canDownload = useCallback(
    (item: MediaItem) => item.files.length > 0 || !!item.container,
    [],
  );

  const scheduleRetry = useCallback((attempt: number) => {
    const delay = Math.min(5000 * 2 ** Math.max(0, attempt - 1), 60_000);
    const timer = setTimeout(() => {
      retryTimersRef.current.delete(timer);
      pumpRef.current?.();
    }, delay);
    retryTimersRef.current.add(timer);
  }, []);
  useEffect(
    () => () => {
      for (const timer of retryTimersRef.current) {
        clearTimeout(timer);
      }
    },
    [],
  );
  useEffect(() => {
    const sub = Network.addNetworkStateListener((state) => {
      if (state.isConnected) {
        pumpRef.current?.();
      }
    });
    return () => sub.remove();
  }, []);

  const execute = useCallback(
    (
      item: MediaItem,
      run: (hooks: TransferHooks) => Promise<DownloadEntry>,
      startingProgress: number,
    ) => {
      if (runningRef.current.has(item.id)) {
        return;
      }
      runningRef.current.add(item.id);
      rememberItem(item);
      persistWanted();
      trackProgress(item.id, startingProgress);
      void (async () => {
        let requeue = false;
        try {
          const entry = await run({
            onTask: (handle) => {
              handlesRef.current.set(item.id, handle);
              // Honour a cancel that landed before there was a handle to act on.
              return !cancelledRef.current.delete(item.id);
            },
            onProgress: (frac) => {
              // Bytes are flowing again: the network is fine, forget the streak.
              if (frac > 0) {
                attemptsRef.current.delete(item.id);
              }
              prepared(item.id);
              trackProgress(item.id, frac);
              askAhead(queueRef.current, activeItemsRef.current);
              wake.release();
            },
            onEnded: (taskId) => wake.hold(taskId),
            onPreparing: (progress) => {
              preparing(item.id);
              trackProgress(item.id, shownProgress(progress));
            },
          });
          upsertEntry(item.id, entry);
          attemptsRef.current.delete(item.id);
        } catch (err) {
          const cancelled = err instanceof Error && err.message === CANCELLED;
          if (!cancelled && err instanceof TransferInterrupted) {
            // Network died, not the download: requeue, retry on backoff. No
            // alert - there's nothing the user can do about a tunnel.
            requeue = true;
            attemptsRef.current.set(item.id, (attemptsRef.current.get(item.id) ?? 0) + 1);
            console.log(`[downloads] interrupted ${item.id}: ${err.message}`);
          } else if (!cancelled) {
            // Cancels are user-initiated; real failures must be VISIBLE (e.g. a
            // server without the /download endpoint, or a truncated transfer).
            console.log(
              `[downloads] FAILED ${item.id}: ${err instanceof Error ? err.message : String(err)}`,
            );
            Alert.alert(item.metadata?.title ?? item.title, t('offline.failed'));
          }
        } finally {
          runningRef.current.delete(item.id);
          cancelledRef.current.delete(item.id);
          handlesRef.current.delete(item.id);
          markPaused(item.id, false);
          prepared(item.id);
          if (requeue) {
            syncQueue([item.id, ...queueRef.current.filter((id) => id !== item.id)]);
          } else {
            forgetItem(item.id);
            attemptsRef.current.delete(item.id);
          }
          persistWanted();
          setActive((a) => {
            const { [item.id]: _dropped, ...rest } = a;
            return rest;
          });
          if (requeue) {
            scheduleRetry(attemptsRef.current.get(item.id) ?? 1);
          } else {
            pumpRef.current?.();
          }
        }
      })();
    },
    [
      askAhead,
      forgetItem,
      markPaused,
      prepared,
      preparing,
      persistWanted,
      rememberItem,
      scheduleRetry,
      syncQueue,
      trackProgress,
      upsertEntry,
      wake,
      t,
    ],
  );

  const runDownload = useCallback(
    (item: MediaItem) => {
      if (!client) {
        return;
      }
      execute(item, (hooks) => runTransfer(client, orderFor(item), hooks), 0);
    },
    [client, execute, orderFor],
  );

  const pump = useCallback(() => {
    if (!client) {
      return;
    }
    while (runningRef.current.size < MAX_CONCURRENT && queueRef.current.length > 0) {
      const [id, ...rest] = queueRef.current;
      if (!id) {
        break;
      }
      syncQueue(rest);
      const item = activeItemsRef.current.get(id);
      if (item) {
        runDownload(item);
      }
    }
  }, [client, runDownload, syncQueue]);
  useEffect(() => {
    pumpRef.current = pump;
  }, [pump]);
  useEffect(() => {
    if (client) {
      pumpRef.current?.();
    }
  }, [client]);

  const start = useCallback(
    (item: MediaItem) => {
      if (!client || runningRef.current.has(item.id) || queueRef.current.includes(item.id)) {
        return;
      }
      if (hasEntry(item.id)) {
        share(item.id);
        return;
      }
      rememberItem(item);
      syncQueue([...queueRef.current, item.id]);
      persistWanted();
      pump();
    },
    [client, hasEntry, persistWanted, pump, rememberItem, share, syncQueue],
  );

  const reconciledRef = useRef(false);
  useEffect(() => {
    if (!client || reconciledRef.current) {
      return;
    }
    reconciledRef.current = true;
    void reconcileTransfers({
      client,
      isRunning: (itemId) => runningRef.current.has(itemId),
      hasEntry,
      markPaused,
      execute,
      start,
    });
  }, [client, execute, hasEntry, markPaused, start]);

  const pause = useCallback(
    (itemId: string) => {
      const handle = handlesRef.current.get(itemId);
      if (!handle) {
        return;
      }
      markPaused(itemId, true);
      handle.pause();
    },
    [markPaused],
  );

  const resume = useCallback(
    (itemId: string) => {
      const handle = handlesRef.current.get(itemId);
      if (!handle) {
        return;
      }
      markPaused(itemId, false);
      handle.resume();
    },
    [markPaused],
  );

  const cancel = useCallback(
    (itemId: string) => {
      if (queueRef.current.includes(itemId)) {
        syncQueue(queueRef.current.filter((id) => id !== itemId));
        forgetItem(itemId);
        attemptsRef.current.delete(itemId);
        persistWanted();
        return;
      }
      const handle = handlesRef.current.get(itemId);
      if (!handle) {
        // Running, but no platform task yet: flag it so the transfer cancels
        // itself once it has a handle, instead of a silent no-op.
        if (runningRef.current.has(itemId)) {
          cancelledRef.current.add(itemId);
        }
        return;
      }
      handle.cancel();
    },
    [forgetItem, persistWanted, syncQueue],
  );

  return {
    entries,
    everyone,
    active,
    pausedIds,
    preparingIds,
    queuedIds,
    activeItems,
    canDownload,
    start,
    pause,
    resume,
    cancel,
    remove,
    drop,
  };
}
