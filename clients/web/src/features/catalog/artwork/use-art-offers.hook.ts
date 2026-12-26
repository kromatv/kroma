import type { ArtKind, ArtOffers } from '@kromatv/client/media';
import { useQuery } from '@tanstack/react-query';

import { type ArtSubject, artKeys, subjectOf } from '#web/features/catalog/artwork/art-subject';
import { useAuth } from '#web/shared/lib/providers/auth';

/** The pictures TMDB has for a title or a season, while they are read
 * (`offers` undefined), once they are, or once TMDB did not answer. */
export interface ArtChoices {
  offers: ArtOffers | undefined;
  failed: boolean;
  retry: () => void;
}

/** What TMDB has for a title or a season, read when the artwork dialog opens. */
export function useArtOffers(kind: ArtKind, raw: string): ArtChoices {
  const { client } = useAuth();
  const subject: ArtSubject = subjectOf(kind, raw);
  const { data, isError, isFetching, refetch } = useQuery({
    queryKey: artKeys(subject).offers,
    queryFn: () => client.media.chosenArt.offers(subject.kind, subject.id),
    retry: false,
  });
  return {
    offers: data,
    failed: isError && !isFetching && !data,
    retry: () => void refetch(),
  };
}
