import type { DownloadTask } from '@kesha-antonov/react-native-background-downloader';
import type { KromaClient } from '@kromatv/client';
import { MediaItem } from '@kromatv/client/media';
import { z } from 'zod';
import { canRawDownload, downloadCopyCodecs, mobileVideoCodecs } from '#mobile/player/caps';
import { withKeptAudio } from './audio-choice';
import { preparedDownload, type SettledDownload } from './prepared';
import { sourceBytes, withSmallPicture } from './smaller/picture';
import { currentPath, mediaPath } from './store';
import type { TransferHooks } from './transfer-hooks';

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

/** Null when the task was not created by this code, or predates this format. */
export function transferMetaOf(task: Pick<DownloadTask, 'metadata'>): TransferMeta | null {
  const meta = TransferMeta.safeParse(task.metadata);
  return meta.success ? { ...meta.data, fileUri: currentPath(meta.data.fileUri) } : null;
}

// Raw original only when everything in it plays offline on this device and
// every track is kept; otherwise the server remuxes, narrowing codecs to what
// this device decodes and tracks to the ones asked for.
const takesRaw = ({ item, audio, size }: TransferOrder) =>
  audio === null && size === undefined && canRawDownload(item);

const extensionOf = (item: MediaItem) => (item.container || 'mp4').toLowerCase();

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
    fileUri: mediaPath(item.id, raw ? extensionOf(item) : 'mp4'),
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

/** What the transfer of this order writes and where from, once the server has
 * the file ready or streams it. */
export async function plannedTransfer(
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
