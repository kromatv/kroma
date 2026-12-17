import type { DiscoverEntry } from '@kromatv/client/discovery';
import type { SearchHit, TmdbCredit } from '@kromatv/client/media';
import { creditsOutsideLibrary, posterColors } from '@kromatv/core';
import { useMemo } from 'react';
import { useClient, useNav } from '#tv/shared/navigation/router';
import type { GridCard } from '#tv/features/catalog/home/poster-grid.component';

const entryOf = (credit: TmdbCredit): DiscoverEntry => ({
  kind: credit.mediaType === 'tv' ? 'show' : 'movie',
  tmdbId: credit.tmdbId,
  title: credit.title,
  year: credit.year ?? null,
  posterUrl: credit.posterUrl ?? null,
  backdropUrl: credit.backdropUrl ?? null,
  overview: credit.overview ?? null,
  rating: null,
  inLibrary: false,
  localId: null,
  requestId: null,
  requestStatus: null,
  requestProgress: null,
});

const creditLine = (credit: TmdbCredit) =>
  [credit.year, credit.character].filter(Boolean).join(' · ') || undefined;

/** The poster cards for a person's provider credits that the library does not
 *  hold, each opening that title's discover page: null until both the library
 *  and the provider have answered. */
export function usePersonElsewhere(
  credits: TmdbCredit[] | null,
  held: SearchHit[] | null,
): GridCard[] | null {
  const client = useClient();
  const nav = useNav();
  return useMemo(() => {
    if (credits === null || held === null) {
      return null;
    }
    return creditsOutsideLibrary(credits, held).map((credit) => ({
      id: `tmdb:${credit.mediaType}:${credit.tmdbId}`,
      title: credit.title,
      overline: creditLine(credit),
      poster: (width: number) => client.media.artwork.resolve(credit.posterUrl, width),
      colors: posterColors(String(credit.tmdbId)),
      onClick: () => nav.go('discover', { entry: entryOf(credit) }),
    }));
  }, [credits, held, client, nav]);
}
