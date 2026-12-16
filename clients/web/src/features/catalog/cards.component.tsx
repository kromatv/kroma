import type { CardSection, MediaCard, SubjectId } from '@kromatv/client/media';
import type { Reaction } from '@kromatv/client/playback';
import { genreLabels, posterColors } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { memo } from 'react';
import type { GridInsert } from '#web/features/catalog/use-grid-inserts.hook';
import { VirtualTileGrid } from '#web/features/catalog/virtual-tile-grid.component';
import type { MovieCardView, ShowView } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';
import { useMyList } from '#web/shared/lib/providers/mylist';
import { useReactions } from '#web/shared/lib/providers/reactions';
import { useWatched } from '#web/shared/lib/providers/watched';
import { Poster } from '#web/shared/ui';
import { RouteLink } from '#web/shared/ui/navigation/route-link.component';

function useMarks() {
  const { isWatched, toggleWatched } = useWatched();
  const { inList, toggle: toggleList } = useMyList();
  const { reactionOf, react } = useReactions();
  return (id: SubjectId, title: SubjectId = id) => ({
    watched: isWatched(id),
    onToggleWatched: () => toggleWatched(id),
    inList: inList(id),
    onToggleList: () => toggleList(id),
    reaction: reactionOf(title),
    onReact: (next: Reaction | null) => react(title, next),
  });
}

// Cards are memo()d: a home page renders hundreds of them, and without memo any
// parent state change (hover, a poll refetch, router transitions) re-renders every card.
export const MoviePoster = memo(function MoviePoster({
  item,
  width,
  caption,
}: Readonly<{ item: MovieCardView; width?: number; caption?: boolean }>) {
  const t = useT();
  const marks = useMarks();
  return (
    <Poster
      title={item.title}
      genre={t('content.film')}
      colors={posterColors(item.id)}
      poster={item.poster}
      width={width}
      caption={caption}
      {...marks(item.id)}
      asChild
    >
      <RouteLink to="/movies/$id" params={{ id: item.id }} />
    </Poster>
  );
});

export const ShowPoster = memo(function ShowPoster({
  show,
  width,
  caption,
}: Readonly<{ show: ShowView; width?: number; caption?: boolean }>) {
  const t = useT();
  const marks = useMarks();
  return (
    <Poster
      title={show.title}
      genre={t('content.seasonCount', { count: show.seasonCount })}
      colors={posterColors(show.id)}
      poster={show.poster}
      width={width}
      caption={caption}
      progress={show.progress ?? null}
      {...marks(show.id)}
      asChild
    >
      <RouteLink to="/shows/$id" params={{ id: show.id }} />
    </Poster>
  );
});

type SectionEntry = CardSection['items'][number];

const titleOf = (item: MediaCard): SubjectId => item.showId ?? item.id;

/** Same watched badge + show-progress affordances as the catalogue grids, so the
 * home rows and the "Suggestions IA" rail stay visually consistent with them. */
export const SectionPoster = memo(function SectionPoster({
  entry,
  width,
}: Readonly<{ entry: SectionEntry; width?: number }>) {
  const t = useT();
  const { client } = useAuth();
  const marks = useMarks();
  if (entry.type === 'show') {
    const { show } = entry;
    return (
      <Poster
        title={show.title}
        genre={genreLabels(t, show.metadata)[0] ?? t('content.series')}
        colors={posterColors(show.id)}
        poster={client.media.artwork.showPosterFor(show)}
        width={width}
        progress={show.progress ?? null}
        {...marks(show.id)}
        asChild
      >
        <RouteLink to="/shows/$id" params={{ id: show.id }} />
      </Poster>
    );
  }
  const { item } = entry;
  const isEpisode = item.kind === 'episode' && !!item.showId;
  return (
    <Poster
      title={item.title}
      genre={genreLabels(t, item.metadata)[0] ?? t(isEpisode ? 'content.series' : 'content.film')}
      colors={posterColors(item.id)}
      poster={client.media.artwork.posterFor(item)}
      width={width}
      {...marks(item.id, titleOf(item))}
      asChild
    >
      {isEpisode ? (
        <RouteLink to="/shows/$id" params={{ id: item.showId ?? item.id }} />
      ) : (
        <RouteLink to="/movies/$id" params={{ id: item.id }} />
      )}
    </Poster>
  );
});

export function MovieGrid({
  movies,
  inserts,
}: Readonly<{ movies: MovieCardView[]; inserts?: (columns: number) => GridInsert[] }>) {
  return (
    <VirtualTileGrid
      data={movies}
      inserts={inserts}
      keyOf={(item) => item.id}
      renderItem={(item, width) => <MoviePoster item={item} width={width} />}
    />
  );
}

export function ShowGrid({
  shows,
  inserts,
}: Readonly<{ shows: ShowView[]; inserts?: (columns: number) => GridInsert[] }>) {
  return (
    <VirtualTileGrid
      data={shows}
      inserts={inserts}
      keyOf={(show) => show.id}
      renderItem={(show, width) => <ShowPoster show={show} width={width} />}
    />
  );
}

/** A movie or a show, tagged so a mixed list (e.g. one person's filmography)
 * renders each tile with the right poster + navigation. */
export type CatalogEntry =
  | { kind: 'movie'; movie: MovieCardView }
  | { kind: 'show'; show: ShowView };

/** A grid mixing movies and shows in the given order (server-ranked). */
export function CatalogGrid({ entries }: Readonly<{ entries: CatalogEntry[] }>) {
  return (
    <VirtualTileGrid
      data={entries}
      keyOf={(e) => (e.kind === 'movie' ? e.movie.id : e.show.id)}
      renderItem={(e, width) =>
        e.kind === 'movie' ? (
          <MoviePoster item={e.movie} width={width} />
        ) : (
          <ShowPoster show={e.show} width={width} />
        )
      }
    />
  );
}
