import type { SearchHit, TmdbCredit } from '@kromatv/client/media';

const creditKey = (kind: TmdbCredit['mediaType'], tmdbId: number) => `${kind}:${tmdbId}`;

function heldKeys(hit: SearchHit): string[] {
  if (hit.type === 'show') {
    return hit.show.metadata ? [creditKey('tv', hit.show.metadata.tmdbId)] : [];
  }
  if (hit.type === 'movie') {
    return hit.item.metadata ? [creditKey('movie', hit.item.metadata.tmdbId)] : [];
  }
  return [];
}

/** The provider credits of a person that the library does not hold, in the
 *  provider's order. A title counts as held when one of `held` carries its
 *  provider id for the same kind: a film and a show may share a number. */
export function creditsOutsideLibrary(
  credits: readonly TmdbCredit[],
  held: readonly SearchHit[],
): TmdbCredit[] {
  const inLibrary = new Set(held.flatMap(heldKeys));
  return credits.filter((credit) => !inLibrary.has(creditKey(credit.mediaType, credit.tmdbId)));
}

/** The quieter line under a credit's title: its year and the part played, as
 *  far as the provider knows them, or nothing when it knows neither. */
export function creditLine(credit: Readonly<TmdbCredit>): string | undefined {
  return [credit.year, credit.character].filter(Boolean).join(' · ') || undefined;
}
