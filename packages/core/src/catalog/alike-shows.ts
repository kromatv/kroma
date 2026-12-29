import type { Show } from '@kromatv/client/media';
import { genreSlugs } from './genre';

const FEWEST = 3;
const MOST = 12;

type Compared = Pick<Show, 'id' | 'metadata'>;

/** The series of `shows` that share a genre with `show`, or any of the others where too few do. */
export function alikeShows<T extends Compared>(shows: readonly T[], show: Compared): T[] {
  const genres = new Set(genreSlugs(show.metadata));
  const others = shows.filter(({ id }) => id !== show.id);
  const related = others.filter(({ metadata }) =>
    genreSlugs(metadata).some((genre) => genres.has(genre)),
  );
  return (related.length >= FEWEST ? related : others).slice(0, MOST);
}
