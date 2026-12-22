import type { CardSection, MediaCard, Show, ShowId, SubjectId } from '@kromatv/client/media';
import type { Reaction } from '@kromatv/client/playback';
import { genreLabels, posterColors } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { memo } from 'react';
import type { MovieCardView, ShowView } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useMyList } from '#web/shared/lib/providers/mylist';
import { useReactions } from '#web/shared/lib/providers/reactions';
import { useWatched } from '#web/shared/lib/providers/watched';
import { Poster, type PosterProps } from '#web/shared/ui';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

function useMarks(id: SubjectId, rated: SubjectId = id) {
  const { isWatched, toggleWatched } = useWatched();
  const { inList, toggle } = useMyList();
  const { reactionOf, react } = useReactions();
  return {
    watched: isWatched(id),
    onToggleWatched: () => toggleWatched(id),
    inList: inList(id),
    onToggleList: () => toggle(id),
    reaction: reactionOf(rated),
    onReact: (next: Reaction | null) => react(rated, next),
  };
}

type Face = Pick<PosterProps, 'genre' | 'poster' | 'width' | 'caption'>;

function ShowTile({ show, ...face }: Readonly<Face & { show: Show }>) {
  return (
    <Poster
      title={show.title}
      colors={posterColors(show.id)}
      progress={show.progress}
      {...face}
      {...useMarks(show.id)}
      asChild
    >
      <RouteLink to="/shows/$id" params={{ id: show.id }} />
    </Poster>
  );
}

interface ItemTileProps extends Face {
  item: MediaCard;
  show?: ShowId | null;
}

function ItemTile({ item, show, ...face }: Readonly<ItemTileProps>) {
  return (
    <Poster
      title={item.title}
      colors={posterColors(item.id)}
      {...face}
      {...useMarks(item.id, show ?? item.id)}
      asChild
    >
      {show ? (
        <RouteLink to="/shows/$id" params={{ id: show }} />
      ) : (
        <RouteLink to="/movies/$id" params={{ id: item.id }} />
      )}
    </Poster>
  );
}

type TileSize = Pick<Face, 'width' | 'caption'>;

// Cards are memo()d: a home page renders hundreds of them, and without memo any
// parent state change (hover, a poll refetch, router transitions) re-renders every card.
export const MoviePoster = memo(function MoviePoster({
  item,
  ...size
}: Readonly<TileSize & { item: MovieCardView }>) {
  return <ItemTile item={item} genre={useT()('content.film')} poster={item.poster} {...size} />;
});

export const ShowPoster = memo(function ShowPoster({
  show,
  ...size
}: Readonly<TileSize & { show: ShowView }>) {
  const seasons = useT()('content.seasonCount', { count: show.seasonCount });
  return <ShowTile show={show} genre={seasons} poster={show.poster} {...size} />;
});

type SectionEntry = CardSection['items'][number];

function SectionShow({ show, width }: Readonly<{ show: Show; width?: number }>) {
  const t = useT();
  const { artwork } = useAuth().client.media;
  const genre = genreLabels(t, show.metadata)[0] ?? t('content.series');
  return <ShowTile show={show} genre={genre} poster={artwork.showPosterFor(show)} width={width} />;
}

function SectionItem({ item, width }: Readonly<{ item: MediaCard; width?: number }>) {
  const t = useT();
  const { artwork } = useAuth().client.media;
  const show = item.kind === 'episode' ? item.showId : null;
  const genre = genreLabels(t, item.metadata)[0] ?? t(show ? 'content.series' : 'content.film');
  return (
    <ItemTile
      item={item}
      show={show}
      genre={genre}
      poster={artwork.posterFor(item)}
      width={width}
    />
  );
}

/** Same watched badge + show-progress affordances as the catalogue grids, so the
 * home rows and the "Suggestions IA" rail stay visually consistent with them. */
export const SectionPoster = memo(function SectionPoster({
  entry,
  width,
}: Readonly<{ entry: SectionEntry; width?: number }>) {
  return entry.type === 'show' ? (
    <SectionShow show={entry.show} width={width} />
  ) : (
    <SectionItem item={entry.item} width={width} />
  );
});
