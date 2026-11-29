import type { MediaItem } from '@kromatv/client/media';
import { type Chapter, useChapterTrack } from '@kromatv/ui';
import { useQuery } from '@tanstack/react-query';
import { useClient } from '#mobile/lib/session';

interface ChapterSource {
  durSec: number;
  online: boolean;
}

/** The scrub bar's chapters: the file's own, else the cuts its intro and
 *  credits markers make. A download played offline has only its markers. */
export function usePlayerChapters(item: MediaItem, { durSec, online }: ChapterSource): Chapter[] {
  const client = useClient();
  const { data } = useQuery({
    ...client.query.media.chapters(item.id),
    enabled: online,
    staleTime: Infinity,
  });
  return useChapterTrack(data, item.markers ?? undefined, durSec).chapters;
}
