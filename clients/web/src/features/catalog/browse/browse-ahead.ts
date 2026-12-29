import type { BrowseSearch } from '#web/features/catalog/browse/browse-search';
import { genresOf, languagesOf } from '#web/features/catalog/browse/browse-tallies';
import {
  type Browsable,
  filmsIn,
  showsIn,
  type ViewOf,
} from '#web/features/catalog/browse/browse-views';

function drawing<T extends Browsable>(viewOf: ViewOf<T>) {
  return (titles: readonly T[], search: BrowseSearch): void => {
    viewOf(titles, search);
    genresOf(titles);
    languagesOf(titles);
  };
}

/** Works out all that Films shows of `titles` for `search`, before it opens. */
export const drawFilms = drawing(filmsIn);

/** The same for Series. */
export const drawShows = drawing(showsIn);
