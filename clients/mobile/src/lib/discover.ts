import type { KromaClient } from '@kromatv/client';
import { type DiscoverEntry, tmdbKindOf } from '@kromatv/client/discovery';
import type { PersonDetailResponse, TmdbCredit } from '@kromatv/client/media';
import { creditLine, sizedImageUrl } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import type { CardModel } from '#mobile/components/cards';

export function discoverCard(entry: DiscoverEntry, client: KromaClient, width: number): CardModel {
  return {
    key: `tmdb:${entry.tmdbId}`,
    title: entry.title,
    subtitle: entry.year ? String(entry.year) : undefined,
    poster: sizedImageUrl(client.media.artwork.resolve(entry.posterUrl), width),
    route: `/discover/${tmdbKindOf(entry.kind)}/${entry.tmdbId}`,
  };
}

export function creditCard(
  t: Translate,
  client: KromaClient,
  width: number,
): (credit: TmdbCredit) => CardModel {
  return (credit) => ({
    key: `tmdb:${credit.mediaType}:${credit.tmdbId}`,
    title: credit.title,
    subtitle: creditLine(t, credit),
    poster: sizedImageUrl(client.media.artwork.resolve(credit.posterUrl), width),
    route: `/discover/${credit.mediaType}/${credit.tmdbId}`,
  });
}

export function providerCredits(
  lookup: Readonly<{ isPending: boolean; data?: PersonDetailResponse }>,
): TmdbCredit[] | null {
  if (lookup.isPending) {
    return null;
  }
  return lookup.data?.credits ?? [];
}
