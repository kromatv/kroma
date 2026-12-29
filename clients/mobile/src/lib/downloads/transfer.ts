import {
  createDownloadTask,
  type DownloadTask,
} from '@kesha-antonov/react-native-background-downloader';
import type { KromaClient } from '@kromatv/client';
import * as FileSystem from 'expo-file-system/legacy';
import { isCutShort } from './cut-short';
import { type DrivenTask, driveTask } from './drive-task';
import { shelve } from './film-shelf';
import { ensureDir, gatherDownloads } from './paths';
import { fetchSidecars } from './sidecars';
import type { DownloadEntry } from './store';
import type { TransferHooks } from './transfer-hooks';
import {
  discardMade,
  plannedTransfer,
  type TransferMeta,
  type TransferOrder,
} from './transfer-order';

// Below this, a failure answered with media headers.
const MIN_PLAUSIBLE_BYTES = 512 * 1024;

// A chunked remux that dies closes the connection cleanly, with no Content-Length to contradict
// it. Its size only has a floor: a lossless track made AAC shrinks a file a lot.
function assertWhole({ raw, exact, estimatedTotal }: TransferMeta, size: number): void {
  if ((raw || exact) && estimatedTotal && size !== estimatedTotal) {
    throw new Error(`truncated: ${size} of ${estimatedTotal} bytes`);
  }
  if (size < MIN_PLAUSIBLE_BYTES) {
    throw new Error(`truncated: ${size} bytes`);
  }
}

async function sizeOnDisk(fileUri: string): Promise<number> {
  const info = await FileSystem.getInfoAsync(fileUri);
  return info.exists && 'size' in info ? (info.size ?? 0) : 0;
}

async function finalizeTransfer(client: KromaClient, meta: TransferMeta): Promise<DownloadEntry> {
  const { item, fileUri } = meta;
  const size = await sizeOnDisk(fileUri);
  assertWhole(meta, size);
  if (!meta.raw && (await isCutShort(fileUri, size))) {
    throw new Error(`unfinished: ${size} bytes`);
  }

  discardMade(client, meta);
  await client.session.exchangeUnderway();
  const sidecars = await fetchSidecars(client, item);
  return {
    itemId: item.id,
    item,
    fileUri: await shelve(item, fileUri),
    posterUrl: client.media.artwork.posterFor(item),
    backdropUrl: client.media.artwork.backdropFor(item),
    sizeBytes: size,
    downloadedAt: new Date().toISOString(),
    ...sidecars,
  };
}

// Nothing half-written survives a failure: the file would otherwise be an
// orphan no index entry claims.
async function wholeOrNothing(
  { fileUri }: TransferMeta,
  transfer: () => Promise<DownloadEntry>,
): Promise<DownloadEntry> {
  try {
    return await transfer();
  } catch (error) {
    await FileSystem.deleteAsync(fileUri, { idempotent: true }).catch(() => undefined);
    throw error;
  }
}

/** Downloads a title through the platform's background downloader (NSURLSession
 * on iOS, a DownloadManager or data-transfer job on Android), which outlives the
 * app, then checks the file. Throws on failure; the caller owns the queue. */
export async function runTransfer(
  client: KromaClient,
  order: TransferOrder,
  hooks: TransferHooks,
): Promise<DownloadEntry> {
  await client.session.exchangeUnderway();
  const { meta, url } = await plannedTransfer(client, order, hooks);
  return wholeOrNothing(meta, async () => {
    await ensureDir();
    // The platform's downloader makes this request, so the bearer is attached by hand.
    const task = createDownloadTask({
      id: meta.item.id,
      url,
      destination: decodeURI(meta.fileUri),
      headers: client.authHeaders(),
      metadata: meta,
      isAllowedOverMetered: !order.wifiOnly,
    });
    await driveTask(task, { estimatedTotal: meta.estimatedTotal, hooks, fresh: true });
    return finalizeTransfer(client, meta);
  });
}

/** A task the platform still holds, and the snapshot it was started from. */
export interface HeldTask {
  task: DownloadTask;
  meta: TransferMeta;
}

/** Re-adopt a transfer the platform kept alive (or finished) while the app was
 * away: rewire its events into fresh hooks, or just validate and index the
 * file if the task already completed. */
export function adoptTransfer(
  client: KromaClient,
  { task, meta }: Pick<HeldTask, 'meta'> & { task: DrivenTask },
  hooks: TransferHooks,
): Promise<DownloadEntry> {
  return wholeOrNothing(meta, async () => {
    if (task.state === 'DONE') {
      hooks.onEnded?.(task.id);
    } else {
      await driveTask(task, { estimatedTotal: meta.estimatedTotal, hooks, fresh: false });
    }
    gatherDownloads();
    return finalizeTransfer(client, meta);
  });
}
