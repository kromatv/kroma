// Hands a title's transfer to the platform's background downloader (NSURLSession
// on iOS, DownloadManager/data-transfer job on Android) so it survives
// backgrounding, then validates the result. Throws on failure; the caller owns
// queueing and UI state.

import {
  createDownloadTask,
  type DownloadTask,
} from '@kesha-antonov/react-native-background-downloader';
import type { KromaClient } from '@kromatv/client';
import { MediaItem } from '@kromatv/client/media';
import * as FileSystem from 'expo-file-system/legacy';
import { z } from 'zod';
import { canRawDownload, downloadCopyCodecs, mobileVideoCodecs } from '#mobile/player/caps';
import { withKeptAudio } from './audio-choice';
import { isCutShort } from './cut-short';
import { preparedDownload, type SettledDownload } from './prepared';
import { fetchSidecars } from './sidecars';
import { sourceBytes, withSmallPicture } from './smaller/picture';
import { currentPath, type DownloadEntry, ensureDir, mediaPath } from './store';
import {
  CANCELLED,
  type TransferHandle,
  type TransferHooks,
  TransferInterrupted,
} from './transfer-hooks';

// Below this, it's a failure response that happened to answer with media headers.
const MIN_PLAUSIBLE_BYTES = 512 * 1024;

// iOS NSURLError codes for "the network went away mid-transfer"; background
// sessions absorb most of these on their own, this catches the rest.
const RETRYABLE_IOS = new Set([-1001, -1003, -1004, -1005, -1009, -1020]);
// Android DownloadManager codes: unknown, HTTP data error, cannot resume.
const RETRYABLE_ANDROID = new Set([1000, 1004, 1008]);
const BUSY = 503;

function isNetworkFailure(error: string, code: number): boolean {
  return (
    RETRYABLE_IOS.has(code) ||
    RETRYABLE_ANDROID.has(code) ||
    code === BUSY ||
    /\b503\b|service unavailable/i.test(error) ||
    /network|connection|internet|timed? ?out|unreachable|ECONNRESET|ETIMEDOUT|ENETDOWN|socket/i.test(
      error,
    )
  );
}

const TransferMeta = z.object({
  item: MediaItem,
  fileUri: z.string().nonempty(),
  raw: z.boolean(),
  estimatedTotal: z.number().nullable(),
  exact: z.boolean().optional(),
});
/** Stored as the native task's metadata, so a transfer that outlives the app
 * can be re-adopted from its own snapshot on the next launch. */
export type TransferMeta = z.infer<typeof TransferMeta>;

/** A title to download, the audio tracks to keep by `index` (null: every one),
 * and whether it is the smaller download the server makes. */
export interface TransferOrder {
  item: MediaItem;
  audio: number[] | null;
  size?: 'small';
}

// Raw original only when everything in it plays offline on this device and
// every track is kept; otherwise the server remuxes, narrowing codecs to what
// this device decodes and tracks to the ones asked for.
const takesRaw = ({ item, audio, size }: TransferOrder) =>
  audio === null && size === undefined && canRawDownload(item);

function buildMeta(order: TransferOrder): TransferMeta {
  const raw = takesRaw(order);
  const small = order.size === 'small';
  const item = small ? withSmallPicture(order.item) : order.item;
  return {
    item,
    raw,
    // The remux stream is chunked (no Content-Length); the source file size is a
    // solid estimate since video bytes are copied verbatim.
    estimatedTotal: small ? null : sourceBytes(item),
    fileUri: mediaPath(item.id, raw ? (item.container || 'mp4').toLowerCase() : 'mp4'),
  };
}

/** Null when the task was not created by this code, or predates this format. */
export function transferMetaOf(task: Pick<DownloadTask, 'metadata'>): TransferMeta | null {
  const meta = TransferMeta.safeParse(task.metadata);
  return meta.success ? { ...meta.data, fileUri: currentPath(meta.data.fileUri) } : null;
}

// A streamed remux is a live ffmpeg stream that can never resume mid-byte; iOS
// quietly parks the task instead of failing it, which looks like a frozen download
// without this watchdog. A resume that moves no bytes within this window is
// declared dead and the title restarts.
const RESUME_STALL_MS = 20_000;

function header(headers: Record<string, string | null>, name: string): string | null {
  const found = Object.entries(headers).find(([key]) => key.toLowerCase() === name);
  return found ? found[1] : null;
}

function driveTask(
  task: DownloadTask,
  meta: TransferMeta,
  hooks: TransferHooks,
  fresh: boolean,
): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    let watchdog: ReturnType<typeof setTimeout> | null = null;
    const clearWatchdog = () => {
      if (watchdog) {
        clearTimeout(watchdog);
      }
      watchdog = null;
    };
    const fail = (err: Error) => {
      clearWatchdog();
      void task.stop().catch(() => undefined);
      reject(err);
    };
    task.begin(({ headers }) => {
      // A server without /download answers with the SPA HTML shell (200 text/html);
      // reject anything that isn't media bytes.
      const contentType = header(headers, 'content-type');
      if (contentType && !/video\/|octet-stream|matroska/i.test(contentType)) {
        fail(new Error(`not a media response: ${contentType}`));
      }
    });
    task.progress(({ bytesDownloaded, bytesTotal }) => {
      clearWatchdog();
      const total = bytesTotal > 0 ? bytesTotal : meta.estimatedTotal;
      hooks.onProgress(total && total > 0 ? Math.min(0.99, bytesDownloaded / total) : -1);
    });
    task.done(() => {
      clearWatchdog();
      hooks.onEnded?.(task.id);
      resolve();
    });
    task.error(({ error, errorCode }) => {
      clearWatchdog();
      const message = `${error} (code ${errorCode})`;
      reject(
        isNetworkFailure(error, errorCode) ? new TransferInterrupted(message) : new Error(message),
      );
    });
    const handle: TransferHandle = {
      cancel: () => fail(new Error(CANCELLED)),
      // A user pause emits no event (native swallows the -999); the promise
      // stays pending until resume or cancel.
      pause: () => {
        clearWatchdog();
        void task.pause().catch(() => undefined);
      },
      resume: () => {
        void task.resume().catch((e) => reject(new TransferInterrupted(String(e))));
        clearWatchdog();
        watchdog = setTimeout(
          () => fail(new TransferInterrupted('resume moved no bytes')),
          RESUME_STALL_MS,
        );
      },
    };
    if (!hooks.onTask(handle)) {
      fail(new Error(CANCELLED));
      return;
    }
    // A reattached task may have ended before its handlers were rewired, with
    // its events gone; settle from the state snapshot instead.
    if (task.state === 'DONE') {
      resolve();
    } else if (task.state === 'FAILED' || task.state === 'STOPPED') {
      reject(new TransferInterrupted('transfer died while unattended'));
    } else if (fresh) {
      task.start();
    }
    // else a reattached PAUSED task stays parked until the user resumes it.
  });
}

// A resolved transfer is not proof the file is whole: a chunked remux that dies
// mid-stream closes the connection cleanly, with no Content-Length to contradict
// it. A raw or prepared download's size is known exactly; a streamed remux only
// gets a floor, since AAC-transcoding a lossless track can shrink the file a lot.
function assertWhole({ raw, exact, estimatedTotal }: TransferMeta, size: number): void {
  if ((raw || exact) && estimatedTotal && size !== estimatedTotal) {
    throw new Error(`truncated: ${size} of ${estimatedTotal} bytes`);
  }
  if (size < MIN_PLAUSIBLE_BYTES) {
    throw new Error(`truncated: ${size} bytes`);
  }
}

async function finalizeTransfer(client: KromaClient, meta: TransferMeta): Promise<DownloadEntry> {
  const { item, fileUri } = meta;
  const info = await FileSystem.getInfoAsync(fileUri);
  const size = info.exists && 'size' in info ? (info.size ?? 0) : 0;
  assertWhole(meta, size);
  if (!meta.raw && (await isCutShort(fileUri, size))) {
    throw new Error(`unfinished: ${size} bytes`);
  }

  const { subs, storyboard } = await fetchSidecars(client, item);
  return {
    itemId: item.id,
    item,
    fileUri,
    posterUrl: client.media.artwork.posterFor(item),
    backdropUrl: client.media.artwork.backdropFor(item),
    sizeBytes: size,
    downloadedAt: new Date().toISOString(),
    subs,
    storyboard,
  };
}

// The file the server makes holds only the audio tracks it says it kept, and
// once made ahead its size is exact.
function settledMeta(meta: TransferMeta, settled: SettledDownload): TransferMeta {
  const item = withKeptAudio(meta.item, settled.audio ?? null);
  return settled.status === 'ready'
    ? { ...meta, item, estimatedTotal: settled.bytes, exact: true }
    : { ...meta, item };
}

const choiceOf = (order: TransferOrder) => ({
  copy: downloadCopyCodecs(),
  video: mobileVideoCodecs(),
  audio: order.audio ?? undefined,
  size: order.size,
});

/** Where the file this order downloads stands on the server, which starts
 * making it when nothing is. */
export const askToPrepare = (client: KromaClient, order: TransferOrder) =>
  client.media.download.prepare(order.item.id, choiceOf(order));

/** Asks the server to start making a queued title now, so its file is made, or
 * being written, when its turn comes, even with the app in the background. */
export function prepareAhead(client: KromaClient, order: TransferOrder): void {
  if (takesRaw(order)) {
    return;
  }
  void askToPrepare(client, order).catch(() => undefined);
}

async function plannedTransfer(
  client: KromaClient,
  order: TransferOrder,
  hooks: TransferHooks,
): Promise<{ meta: TransferMeta; url: string }> {
  const meta = buildMeta(order);
  const { id } = meta.item;
  if (meta.raw) {
    return { meta, url: client.media.streamUrl(id) };
  }
  const settled = await preparedDownload(() => askToPrepare(client, order), hooks);
  return { meta: settledMeta(meta, settled), url: client.media.downloadUrl(id, choiceOf(order)) };
}

export async function runTransfer(
  client: KromaClient,
  order: TransferOrder,
  hooks: TransferHooks,
): Promise<DownloadEntry> {
  const { meta, url } = await plannedTransfer(client, order, hooks);
  try {
    await ensureDir();
    // `/download` is session-gated (it costs a server-side ffmpeg for the length
    // of a film), and this transfer is owned by the platform downloader, so the
    // bearer has to be attached by hand.
    const task = createDownloadTask({
      id: meta.item.id,
      url,
      destination: meta.fileUri,
      headers: client.authHeaders(),
      metadata: meta,
    });
    await driveTask(task, meta, hooks, true);
    return await finalizeTransfer(client, meta);
  } catch (err) {
    // Nothing half-written survives a failure: the file would otherwise be an
    // orphan no index entry claims.
    await FileSystem.deleteAsync(meta.fileUri, { idempotent: true }).catch(() => undefined);
    throw err;
  }
}

/** Re-adopt a transfer the platform kept alive (or finished) while the app was
 * away: rewire its events into fresh hooks, or just validate and index the
 * file if the task already completed. */
export async function adoptTransfer(
  client: KromaClient,
  task: DownloadTask,
  meta: TransferMeta,
  hooks: TransferHooks,
): Promise<DownloadEntry> {
  try {
    if (task.state === 'DONE') {
      hooks.onEnded?.(task.id);
    } else {
      await driveTask(task, meta, hooks, false);
    }
    return await finalizeTransfer(client, meta);
  } catch (err) {
    await FileSystem.deleteAsync(meta.fileUri, { idempotent: true }).catch(() => undefined);
    throw err;
  }
}
