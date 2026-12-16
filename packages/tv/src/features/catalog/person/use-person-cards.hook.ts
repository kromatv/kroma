import type { KromaClient } from '@kromatv/client';
import type { MediaItem, SearchHit, Show } from '@kromatv/client/media';
import { personInvolvement, posterColors } from '@kromatv/core';
import { useMemo } from 'react';
import { type TvNav, useClient, useNav } from '#tv/shared/navigation/router';
import type { GridCard } from '#tv/features/catalog/home/poster-grid.component';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';

interface CardActions {
  client: KromaClient;
  nav: TvNav;
  hold: (title: HeldTitle) => void;
}

const NO_TITLES: SearchHit[] = [];

function showCard(show: Show, { client, nav, hold }: CardActions): GridCard {
  return {
    id: show.id,
    title: show.title,
    poster: (width: number) => client.media.artwork.showPosterFor(show, width),
    colors: posterColors(show.id),
    onClick: () => nav.go('show', { show }),
    onLongPress: () => hold({ kind: 'show', item: show }),
  };
}

function movieCard(item: MediaItem, { client, nav, hold }: CardActions): GridCard {
  return {
    id: item.id,
    title: item.title,
    poster: (width: number) => client.media.artwork.posterFor(item, width),
    colors: posterColors(item.id),
    onClick: () => nav.go('movie', { item }),
    onLongPress: () => hold({ kind: 'movie', item }),
  };
}

function cardsOf(hit: SearchHit, actions: CardActions): GridCard[] {
  if (hit.type === 'show') {
    return [showCard(hit.show, actions)];
  }
  return hit.type === 'movie' ? [movieCard(hit.item, actions)] : [];
}

const metadataOf = (hit: SearchHit) =>
  hit.type === 'show' ? hit.show.metadata : hit.item.metadata;

/** The poster cards for a person's library titles, null until the titles are
 *  known, and what those titles say the person did on them. */
export function usePersonCards(
  titles: SearchHit[] | null,
  name: string,
  hold: (title: HeldTitle) => void,
) {
  const client = useClient();
  const nav = useNav();
  return useMemo(() => {
    const hits = titles ?? NO_TITLES;
    const actions = { client, nav, hold };
    return {
      cards: titles === null ? null : hits.flatMap((hit) => cardsOf(hit, actions)),
      involvement: personInvolvement(hits.map(metadataOf), name),
    };
  }, [titles, name, client, nav, hold]);
}
