import type { DownloadTask } from '@kesha-antonov/react-native-background-downloader';
import type { KromaClient } from '@kromatv/client';
import { MediaItem } from '@kromatv/client/media';
import { z } from 'zod';
import {
  canRawDownload,
  downloadCopyCodecs,
  mobileVideoCodecs,
  playsMixedVideo,
} from '#mobile/player/caps';
import { withKeptAudio } from './audio-choice';
import { Cut, cutFor } from './lanes/cut';
import { currentPath, mediaPath } from './paths';
import { preparedDownload, type SettledDownload } from './prepared';
import { sourceBytes, withSmallPicture } from './smaller/picture';
import type { TransferHooks } from './transfer-hooks';

const DownloadChoice = z.object({
  copy: z.array(z.string()).optional(),
  video: z.array(z.string()).optional(),
  audio: z.array(z.number()).optional(),
  size: z.literal('small').optional(),
  mixed: z.literal(true).optional(),
});
type DownloadChoice = z.infer<typeof DownloadChoice>;

const TransferMeta = z.object({
  item: MediaItem,
  fileUri: z.string().nonempty(),
  raw: z.boolean(),
  estimatedTotal: z.number().nullable(),
  exact: z.boolean().optional(),
  choice: DownloadChoice.optional(),
  cut: Cut.optional(),
});
/** Stored as the native task's metadata, so a transfer that outlives the app
 * can be re-adopted from its own snapshot on the next launch. `choice` is what
 * the server made the file for, absent for a file it sends as it is. `cut` is how
 * several connections carry it, absent for one. */
export type TransferMeta = z.infer<typeof TransferMeta>;

/** A title to download, the audio tracks to keep by `index` (null: every one),
 * whether it is the smaller download the server makes, whether it waits for
 * Wi-Fi rather than use mobile data, and whether several connections may carry
 * it. */
export interface TransferOrder {
  item: MediaItem;
  audio: number[] | null;
  size?: 'small';
  wifiOnly?: true;
  lanes?: true;
}

/** Null when this code did not write `kept`, or wrote it before this format. */
export function transferMetaFrom(kept: unknown): TransferMeta | null {
  const meta = TransferMeta.safeParse(kept);
  return meta.success ? { ...meta.data, fileUri: currentPath(meta.data.fileUri) } : null;
}

/** {@link transferMetaFrom} what the platform kept with a task. */
export const transferMetaOf = ({ metadata }: Pick<DownloadTask, 'metadata'>) =>
  transferMetaFrom(metadata);

const rawContainer = ({ item, audio, size }: TransferOrder) =>
  audio === null && size === undefined && canRawDownload(item) ? item.container : null;

const choiceOf = (order: TransferOrder): DownloadChoice => ({
  copy: downloadCopyCodecs(),
  video: mobileVideoCodecs(),
  audio: order.audio ?? undefined,
  size: order.size,
  ...(order.size && playsMixedVideo() ? { mixed: true } : {}),
});

function buildMeta(order: TransferOrder): TransferMeta {
  const container = rawContainer(order);
  const raw = container !== null;
  const small = order.size === 'small';
  const item = small ? withSmallPicture(order.item) : order.item;
  return {
    item,
    raw,
    choice: raw ? undefined : choiceOf(order),
    // The remux is chunked, with no Content-Length; the video is copied, so the source's size is
    // close.
    estimatedTotal: small ? null : sourceBytes(item),
    fileUri: mediaPath(item.id, container?.toLowerCase() ?? 'mp4'),
  };
}

function settledMeta(meta: TransferMeta, settled: SettledDownload): TransferMeta {
  const pictured = settled.picture ? withSmallPicture(meta.item, settled.picture) : meta.item;
  const item = withKeptAudio(pictured, settled.audio ?? null);
  return settled.status === 'ready'
    ? { ...meta, item, estimatedTotal: settled.bytes, exact: true }
    : { ...meta, item, estimatedTotal: settled.weighs ?? meta.estimatedTotal };
}

/** Where the file this order downloads stands on the server, which starts
 * making it when nothing is. */
export const askToPrepare = (client: KromaClient, order: TransferOrder) =>
  client.media.download.prepare(order.item.id, choiceOf(order));

/** Asks the server to start making a queued title now, so its file is made, or
 * being written, when its turn comes, even with the app in the background. */
export function prepareAhead(client: KromaClient, order: TransferOrder): void {
  if (rawContainer(order) !== null) {
    return;
  }
  void askToPrepare(client, order).catch(() => undefined);
}

/** Tells the server that the phone has the whole file, so the one it made for
 * it goes. One that is not told deletes it a day later. */
export function discardMade(client: KromaClient, { item, choice }: TransferMeta): void {
  if (choice) {
    void client.media.download.discard(item.id, choice).catch(() => undefined);
  }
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
  const settledAs = settledMeta(meta, settled);
  const cut = order.lanes ? await cutFor(client, settled, settledAs.estimatedTotal) : null;
  return {
    meta: cut ? { ...settledAs, cut } : settledAs,
    url: client.media.downloadUrl(id, choiceOf(order)),
  };
}
