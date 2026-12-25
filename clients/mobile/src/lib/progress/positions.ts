import type { ContinueItem, MediaItem, ProgressEntry } from '@kromatv/client/media';
import { type QueryClient as Kroma, readsKey } from '@kromatv/client/query';
import { resumeSeconds } from '@kromatv/core';
import type { QueryClient } from '@tanstack/react-query';

/** How far a title was played on this phone. */
export interface PlayedTo {
  item: MediaItem;
  positionMs: number;
  durationMs: number | null;
}

/** The server whose reads hold positions, and the cache they are in. */
export interface PositionReads {
  queryClient: QueryClient;
  client: Kroma;
}

function entryOf({ item, positionMs, durationMs }: PlayedTo): ProgressEntry {
  return { itemId: item.id, positionMs, durationMs, updatedAt: new Date().toISOString() };
}

/** Writes how far a title was played into the read its page and its next
 *  opening use. */
export function keepPosition({ queryClient, client }: PositionReads, played: PlayedTo): void {
  const { queryKey } = client.query.playback.itemProgress(played.item.id);
  queryClient.setQueryData(queryKey, entryOf(played));
}

function isSameStory(a: MediaItem, b: MediaItem): boolean {
  return a.id === b.id || (a.showId !== null && a.showId === b.showId);
}

function toResume(played: PlayedTo): ContinueItem[] {
  const { item } = played;
  const entry = entryOf(played);
  const { positionMs, durationMs, updatedAt } = entry;
  return resumeSeconds(entry, item.durationMs) > 0
    ? [{ item, positionMs, durationMs, updatedAt }]
    : [];
}

/** Does what `keepPosition` does, and writes the position into the lists that
 *  hold the ones of many titles too. */
export function listPosition(reads: PositionReads, played: PlayedTo): void {
  keepPosition(reads, played);
  const { queryClient, client } = reads;
  const { progress, continueWatching } = client.query.playback;
  queryClient.setQueryData(progress().queryKey, (held = []) => [
    entryOf(played),
    ...held.filter(({ itemId }) => itemId !== played.item.id),
  ]);
  queryClient.setQueryData(continueWatching().queryKey, (held = []) => [
    ...toResume(played),
    ...held.filter(({ item }) => !isSameStory(item, played.item)),
  ]);
}

const MOVED_READS = ['itemProgress', 'progress', 'continueWatching', 'upNext', 'watched'];

/** Asks the server at `baseUrl` again for every read that changes once it has
 *  taken a position. */
export async function refreshPositions(queryClient: QueryClient, baseUrl: string): Promise<void> {
  await Promise.all(
    MOVED_READS.map((read) =>
      queryClient.invalidateQueries({ queryKey: readsKey(baseUrl, 'playback', read) }),
    ),
  );
}
