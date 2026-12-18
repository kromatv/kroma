// Offline downloads live in the app's documents directory, indexed in a JSON
// manifest, and play back from disk. Transfers run in the platform downloader
// and survive backgrounding or a kill; iOS drops background tasks on
// force-quit, so those are requeued on launch.

import { setConfig } from '@kesha-antonov/react-native-background-downloader';
import type { KromaClient } from '@kromatv/client';
import type { MediaItem } from '@kromatv/client/media';
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo } from 'react';
import { useT } from '#mobile/lib/i18n';
import { useDownloadPrompt } from '#mobile/lib/notifications/use-download-prompt.hook';
import type { DownloadAccount } from './owners';
import { useTransferQueue } from './queue.hook';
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
  downloading: { item: MediaItem; progress: number; mode: DownloadingMode }[];
  paused: { item: MediaItem; progress: number }[];
  queuedItems: MediaItem[];
  stateFor: (itemId: string) => DownloadState;
  canDownload: (item: MediaItem) => boolean;
  start: (item: MediaItem) => void;
  pause: (itemId: string) => void;
  resume: (itemId: string) => void;
  cancel: (itemId: string) => void;
  remove: (itemId: string) => Promise<void>;
  drop: (itemIds: readonly string[]) => Promise<void>;
  totalBytes: number;
}

const Ctx = createContext<DownloadsApi | null>(null);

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

  // Android surfaces its transfer notifications itself; give it the app's
  // language instead of the library's built-in English.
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

  const {
    entries,
    everyone,
    active,
    pausedIds,
    preparingIds,
    queuedIds,
    activeItems,
    canDownload,
    start: enqueue,
    pause,
    resume,
    cancel,
    remove,
    drop,
  } = useTransferQueue(client, account);

  const promptFirst = useDownloadPrompt();
  const start = useCallback(
    (item: MediaItem) => promptFirst(() => enqueue(item)),
    [enqueue, promptFirst],
  );

  const stateFor = useCallback(
    (itemId: string): DownloadState => {
      const progress = active[itemId];
      if (progress !== undefined) {
        if (pausedIds.includes(itemId)) {
          return { status: 'paused', progress };
        }
        return { status: 'downloading', progress };
      }
      if (queuedIds.includes(itemId)) {
        return { status: 'queued' };
      }
      const entry = entries.find((e) => e.itemId === itemId);
      return entry ? { status: 'done', entry } : { status: 'none' };
    },
    [active, entries, pausedIds, queuedIds],
  );

  const totalBytes = useMemo(() => entries.reduce((sum, e) => sum + e.sizeBytes, 0), [entries]);

  const downloading = useMemo(
    () =>
      Object.entries(active).flatMap(([id, progress]) => {
        if (pausedIds.includes(id)) {
          return [];
        }
        const item = activeItems.get(id);
        return item ? [{ item, progress, mode: modeOf(preparingIds, id) }] : [];
      }),
    [active, activeItems, pausedIds, preparingIds],
  );

  const paused = useMemo(
    () =>
      pausedIds.flatMap((id) => {
        const item = activeItems.get(id);
        const progress = active[id];
        return item && progress !== undefined ? [{ item, progress }] : [];
      }),
    [active, activeItems, pausedIds],
  );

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
      downloading,
      paused,
      queuedItems,
      stateFor,
      canDownload,
      start,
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
      downloading,
      paused,
      queuedItems,
      stateFor,
      canDownload,
      start,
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
