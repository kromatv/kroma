// iOS drops background tasks on a force-quit, so those are queued again at launch.

import { setConfig } from '@kesha-antonov/react-native-background-downloader';
import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo } from 'react';
import { useT } from '#mobile/lib/i18n';
import { useDownloadPrompt } from '#mobile/lib/notifications/use-download-prompt.hook';
import { type Ahead, useAhead } from './ahead/ahead.hook';
import type { DownloadAccount } from './owners';
import type { PaceMeter } from './pace/pace-meter';
import { useTransferQueue } from './queue.hook';
import { useHeldTitles } from './smaller/held.hook';
import { useSizeChoice } from './smaller/size-choice.hook';
import { useSmallerDownloads, type WaitingTitle } from './smaller/smaller.hook';
import type { DownloadEntry, DownloadState } from './store';

export { useDownloadAccount } from './account.hook';
export type { DownloadAccount } from './owners';
export type { DownloadEntry, DownloadState, OfflineSub } from './store';

/** Whether the server is still making an active title, or its bytes flow. */
export type DownloadingMode = 'downloading' | 'preparing';

const modeOf = (preparingIds: string[], id: string): DownloadingMode =>
  preparingIds.includes(id) ? 'preparing' : 'downloading';

interface DownloadsApi {
  entries: DownloadEntry[];
  everyone: DownloadEntry[];
  loaded: boolean;
  ahead: Ahead;
  pace: PaceMeter;
  downloading: { item: MediaItem; progress: number; mode: DownloadingMode }[];
  paused: { item: MediaItem; progress: number }[];
  queuedItems: MediaItem[];
  waiting: WaitingTitle[];
  smaller: ReadonlySet<string>;
  stateFor: (itemId: string) => DownloadState;
  canDownload: (item: MediaItem) => boolean;
  start: (item: MediaItem) => void;
  choose: (item: MediaItem) => void;
  pause: (itemId: string) => void;
  resume: (itemId: string) => void;
  cancel: (itemId: string) => void;
  remove: (itemId: string) => Promise<void>;
  drop: (itemIds: readonly string[]) => Promise<void>;
  totalBytes: number;
}

const Ctx = createContext<DownloadsApi | null>(null);

function restingState(
  itemId: string,
  entries: readonly DownloadEntry[],
  waiting: readonly WaitingTitle[],
): DownloadState {
  const entry = entries.find((e) => e.itemId === itemId);
  if (entry) {
    return { status: 'done', entry };
  }
  const waited = waiting.find(({ item }) => item.id === itemId);
  return waited ? { status: 'waiting', progress: waited.progress } : { status: 'none' };
}

export function useDownloads(): DownloadsApi {
  const value = useContext(Ctx);
  if (!value) {
    throw new Error('useDownloads outside DownloadsProvider');
  }
  return value;
}

export function DownloadsProvider({
  client,
  account,
  children,
}: Readonly<{
  client: KromaClient | null;
  account: DownloadAccount | null;
  children: ReactNode;
}>) {
  const t = useT();

  // Android draws its own transfer notifications, in English unless told.
  useEffect(() => {
    setConfig({
      showNotificationsEnabled: true,
      notificationsGrouping: {
        enabled: false,
        texts: {
          downloadTitle: t('offline.download'),
          downloadStarting: t('offline.queued'),
          downloadProgress: t('offline.downloading', { percent: '{progress}' }),
          downloadPaused: t('offline.paused'),
          downloadFinished: t('offline.downloaded'),
          groupTitle: t('offline.downloads'),
          groupText: t('offline.inProgressCount', { count: '{count}' }),
        },
      },
    });
  }, [t]);

  const titles = useHeldTitles(account);
  const {
    entries,
    everyone,
    loaded,
    active,
    pausedIds,
    preparingIds,
    queuedIds,
    activeItems,
    pace,
    canDownload,
    holds,
    start: enqueue,
    pause,
    resume,
    cancel: dequeue,
    remove,
    drop,
  } = useTransferQueue(client, { account, titles });

  const ahead = useAhead(account, { holds, enqueue, cancel: dequeue, remove });
  const { standAside } = ahead;
  const { waiting, smaller, ask, giveUp } = useSmallerDownloads({
    client,
    titles,
    entries,
    enqueue,
  });
  const promptFirst = useDownloadPrompt();
  const start = useCallback(
    (item: MediaItem) => {
      giveUp(item.id);
      standAside(item.id);
      promptFirst(() => enqueue(item));
    },
    [enqueue, giveUp, promptFirst, standAside],
  );
  const later = (item: MediaItem) => promptFirst(() => ask(item));
  const choose = useSizeChoice({ client, now: start, later });
  const cancel = useCallback(
    (itemId: string) => {
      giveUp(itemId);
      dequeue(itemId);
    },
    [dequeue, giveUp],
  );

  const stateFor = useCallback(
    (itemId: string): DownloadState => {
      const progress = active[itemId];
      if (progress !== undefined) {
        if (pausedIds.includes(itemId)) {
          return { status: 'paused', progress };
        }
        return { status: modeOf(preparingIds, itemId), progress };
      }
      if (queuedIds.includes(itemId)) {
        return { status: 'queued' };
      }
      return restingState(itemId, entries, waiting);
    },
    [active, entries, pausedIds, preparingIds, queuedIds, waiting],
  );

  const totalBytes = entries.reduce((sum, e) => sum + e.sizeBytes, 0);

  const downloading = Object.entries(active).flatMap(([id, progress]) => {
    if (pausedIds.includes(id)) {
      return [];
    }
    const item = activeItems.get(id);
    return item ? [{ item, progress, mode: modeOf(preparingIds, id) }] : [];
  });

  const paused = pausedIds.flatMap((id) => {
    const item = activeItems.get(id);
    const progress = active[id];
    return item && progress !== undefined ? [{ item, progress }] : [];
  });

  const queuedItems = useMemo(
    () =>
      queuedIds.flatMap((id) => {
        const item = activeItems.get(id);
        return item ? [item] : [];
      }),
    [activeItems, queuedIds],
  );

  const value = useMemo<DownloadsApi>(
    () => ({
      entries,
      everyone,
      loaded,
      ahead,
      pace,
      downloading,
      paused,
      queuedItems,
      waiting,
      smaller,
      stateFor,
      canDownload,
      start,
      choose,
      pause,
      resume,
      cancel,
      remove,
      drop,
      totalBytes,
    }),
    [
      entries,
      everyone,
      loaded,
      ahead,
      pace,
      downloading,
      paused,
      queuedItems,
      waiting,
      smaller,
      stateFor,
      canDownload,
      start,
      choose,
      pause,
      resume,
      cancel,
      remove,
      drop,
      totalBytes,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
