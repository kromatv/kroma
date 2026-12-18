import type { ItemId, MediaItem, ShowDetail, ShowId } from '@kromatv/client/media';
import { useQueryClient } from '@tanstack/react-query';
import { useDownloads } from '#mobile/lib/downloads';
import { useClient } from '#mobile/lib/session';
import { type Lookup, noAnswerOf } from './answer';
import { type KeptSource, keptItem, keptShow } from './kept-title';
import { useServerReachable } from './offline';

function useKeptSource(lookup: Lookup): KeptSource | null {
  const client = useClient();
  const queryClient = useQueryClient();
  const { entries } = useDownloads();
  const reachable = useServerReachable();
  if (lookup.data !== undefined || noAnswerOf([lookup], { reachable }) !== 'unkept') {
    return null;
  }
  return { client, queryClient, downloads: entries.map((entry) => entry.item) };
}

/** The film or episode a page draws: its own read's answer, else, with the
 *  server out of reach, the fullest one the phone holds. */
export function useItemOrKept(
  id: ItemId,
  lookup: Lookup & { data: MediaItem | undefined },
): MediaItem | undefined {
  const source = useKeptSource(lookup);
  return source ? keptItem(source, id) : lookup.data;
}

/** The show a page draws: its own read's answer, else, with the server out of
 *  reach, its card and the episodes downloaded on this phone. */
export function useShowOrKept(
  id: ShowId,
  lookup: Lookup & { data: ShowDetail | undefined },
): ShowDetail | undefined {
  const source = useKeptSource(lookup);
  return source ? keptShow(source, id) : lookup.data;
}
