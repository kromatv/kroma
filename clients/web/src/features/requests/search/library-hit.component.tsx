import type { MediaItem, SearchHit, Show, ShowId } from '@kromatv/client/media';
import { episodeTag, posterColors } from '@kromatv/core';
import { EPISODES_ANCHOR } from '#web/shared/lib/catalog/show-search';
import { useAuth } from '#web/shared/lib/providers/auth';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';
import { Poster } from '#web/shared/ui/posters/poster.component';

function ShowHit({ show, width }: Readonly<{ show: Show; width: number }>) {
  const { artwork } = useAuth().client.media;
  return (
    <Poster
      title={show.title}
      colors={posterColors(show.id)}
      poster={artwork.showPosterFor(show)}
      width={width}
      asChild
    >
      <RouteLink to="/shows/$id" params={{ id: show.id }} />
    </Poster>
  );
}

function ItemHit({ item, width }: Readonly<{ item: MediaItem; width: number }>) {
  const { artwork } = useAuth().client.media;
  return (
    <Poster
      title={item.episodeTitle ?? item.title}
      colors={posterColors(item.id)}
      poster={artwork.posterFor(item)}
      width={width}
      asChild
    >
      <RouteLink to="/movies/$id" params={{ id: item.id }} />
    </Poster>
  );
}

interface EpisodeHitProps {
  episode: MediaItem;
  showId: ShowId;
  width: number;
}

function EpisodeHit({ episode, showId, width }: Readonly<EpisodeHitProps>) {
  const { artwork } = useAuth().client.media;
  const { season } = episode;
  return (
    <Poster
      title={episode.episodeTitle ?? episode.title}
      genre={[episode.showTitle, episodeTag(episode)].filter(Boolean).join(' · ')}
      colors={posterColors(episode.id)}
      poster={artwork.posterFor(episode)}
      width={width}
      asChild
    >
      <RouteLink
        to="/shows/$id"
        params={{ id: showId }}
        search={season === null ? {} : { season }}
        hash={EPISODES_ANCHOR}
      />
    </Poster>
  );
}

/** What a search found in the library. An episode wears the poster of its show, so it says
 * which one it is, and opens the show at its season. */
export function LibraryHit({ hit, width }: Readonly<{ hit: SearchHit; width: number }>) {
  if (hit.type === 'show') {
    return <ShowHit show={hit.show} width={width} />;
  }
  const { showId } = hit.item;
  if (hit.type === 'episode' && showId) {
    return <EpisodeHit episode={hit.item} showId={showId} width={width} />;
  }
  return <ItemHit item={hit.item} width={width} />;
}
