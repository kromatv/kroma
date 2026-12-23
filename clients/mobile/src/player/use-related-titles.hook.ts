import type { MediaItem } from '@kromatv/client/media';
import { useQuery } from '@tanstack/react-query';
import { useClient } from '#mobile/lib/session';

const MINUTE_MS = 60_000;
const NONE: MediaItem[] = [];

/** What plays after an episode, or the titles like a film. A title played
 * offline has neither. */
export function useRelatedTitles({ id, kind }: MediaItem, { online }: { online: boolean }) {
  const { query } = useClient();
  const next = useQuery({
    ...query.playback.nextEpisode(id),
    enabled: online && kind === 'episode',
    staleTime: 5 * MINUTE_MS,
  });
  const similar = useQuery({
    ...query.media.similar(id),
    enabled: online && kind === 'movie',
    staleTime: 10 * MINUTE_MS,
  });
  return { next: next.data, similar: similar.data ?? NONE };
}

export type RelatedTitles = ReturnType<typeof useRelatedTitles>;
