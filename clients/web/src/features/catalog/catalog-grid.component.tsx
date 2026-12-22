import { MoviePoster, ShowPoster } from '#web/features/catalog/cards.component';
import type { GridInsert } from '#web/features/catalog/use-grid-inserts.hook';
import { VirtualTileGrid } from '#web/features/catalog/virtual-tile-grid.component';
import type { MovieCardView, ShowView } from '#web/shared/lib/connection/api';

interface Laid {
  inserts?: (columns: number) => GridInsert[];
}

const idOf = ({ id }: { id: string }) => id;

const filmTile = (item: MovieCardView, width: number) => <MoviePoster item={item} width={width} />;

const showTile = (show: ShowView, width: number) => <ShowPoster show={show} width={width} />;

export function MovieGrid({ movies, inserts }: Readonly<Laid & { movies: MovieCardView[] }>) {
  return <VirtualTileGrid data={movies} inserts={inserts} keyOf={idOf} renderItem={filmTile} />;
}

export function ShowGrid({ shows, inserts }: Readonly<Laid & { shows: ShowView[] }>) {
  return <VirtualTileGrid data={shows} inserts={inserts} keyOf={idOf} renderItem={showTile} />;
}

/** A movie or a show, tagged so a mixed list (e.g. one person's filmography)
 * renders each tile with the right poster + navigation. */
export type CatalogEntry =
  | { kind: 'movie'; movie: MovieCardView }
  | { kind: 'show'; show: ShowView };

const entryKey = (entry: CatalogEntry) => idOf(entry.kind === 'movie' ? entry.movie : entry.show);

const entryTile = (entry: CatalogEntry, width: number) =>
  entry.kind === 'movie' ? filmTile(entry.movie, width) : showTile(entry.show, width);

/** A grid mixing movies and shows in the given order (server-ranked). */
export function CatalogGrid({ entries }: Readonly<{ entries: CatalogEntry[] }>) {
  return <VirtualTileGrid data={entries} keyOf={entryKey} renderItem={entryTile} />;
}
