import type { ItemId, MediaItem, ShowDetail, ShowId } from '@kromatv/client/media';
import { useQueryClient } from '@tanstack/react-query';
import { useDownloads } from '#mobile/lib/downloads';
import { useClient } from '#mobile/lib/session';
import { type Lookup, type NoAnswer, noAnswerOf } from './answer';
import { type KeptSource, keptItem, keptShow } from './kept-title';
import { useServerReachable } from './offline';

interface Held {
  source: KeptSource;
  why: NoAnswer;
}

/** Where to look for a title while its own read has no answer, unless the server refused it. */
function useHeld(lookup: Lookup): Held | null {
  const client = useClient();
  const queryClient = useQueryClient();
  const { entries } = useDownloads();
  const reachable = useServerReachable();
  const why = noAnswerOf([lookup], { reachable });
  if (lookup.data !== undefined || why === 'failed') {
    return null;
  }
  const downloads = entries.map((entry) => entry.item);
  return { source: { client, queryClient, downloads }, why };
}

/** What a title's page draws. `isAwaited` while the server is still asked for the whole of it. */
export interface PageTitle<T> {
  title: T | undefined;
  isAwaited: boolean;
}

/** The film or episode a page draws: its own read's answer, else, until the
 *  server gave it or with the server out of reach, the fullest one the phone
 *  holds. */
export function useItemOrKept(
  id: ItemId,
  lookup: Lookup & { data: MediaItem | undefined },
): PageTitle<MediaItem> {
  const held = useHeld(lookup);
  return held
    ? { title: keptItem(held.source, id), isAwaited: held.why === 'waiting' }
    : { title: lookup.data, isAwaited: false };
}

/** The show a page draws: its own read's answer, else its card, with the
 *  episodes downloaded on this phone when the server is out of reach. */
export function useShowOrKept(
  id: ShowId,
  lookup: Lookup & { data: ShowDetail | undefined },
): PageTitle<ShowDetail> {
  const held = useHeld(lookup);
  if (!held) {
    return { title: lookup.data, isAwaited: false };
  }
  const isAwaited = held.why === 'waiting';
  const kept = keptShow(held.source, id);
  return { title: kept && isAwaited ? { ...kept, seasons: [] } : kept, isAwaited };
}
