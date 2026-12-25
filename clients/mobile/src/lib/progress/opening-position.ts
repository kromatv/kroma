import type { ItemId, ProgressEntry } from '@kromatv/client/media';
import { type PendingProgress, shouldReplay } from '@kromatv/core';
import { onlineManager } from '@tanstack/react-query';
import type { PositionReads } from './positions';

const FRESH_MS = 15_000;
const LONGEST_WAIT_MS = 1500;

/** Where a position is looked for before a title opens: the server's reads, and
 *  what this phone still has to send it. */
export interface OpeningSource extends PositionReads {
  held: (itemId: ItemId) => Promise<PendingProgress | null>;
}

const nothing = () => null;

function inTime<T>(work: Promise<T | null>): Promise<T | null> {
  return Promise.race([
    work.catch(nothing),
    new Promise<null>((resolve) => {
      setTimeout(() => resolve(null), LONGEST_WAIT_MS);
    }),
  ]);
}

async function lastRead(
  { queryClient, client }: PositionReads,
  itemId: ItemId,
): Promise<ProgressEntry | null> {
  const read = client.query.playback.itemProgress(itemId);
  if (onlineManager.isOnline()) {
    await inTime(queryClient.query({ ...read, staleTime: FRESH_MS, retry: false }));
  }
  return queryClient.getQueryData(read.queryKey) ?? null;
}

function entryOf({ itemId, positionMs, durationMs, capturedAt }: PendingProgress): ProgressEntry {
  return { itemId, positionMs, durationMs, updatedAt: new Date(capturedAt).toISOString() };
}

/** Where the viewer left a title: what this phone could not send yet unless
 *  they went on elsewhere since, or else the server's answer. A server out of
 *  reach or slower than a second and a half gives way to its last answer. */
export async function openingPosition(
  source: OpeningSource,
  itemId: ItemId,
): Promise<ProgressEntry | null> {
  const [held, read] = await Promise.all([inTime(source.held(itemId)), lastRead(source, itemId)]);
  return held && shouldReplay(held, read) ? entryOf(held) : read;
}
