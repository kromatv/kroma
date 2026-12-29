import type { Library } from '@kromatv/client/media';
import { pickedShelf } from '@kromatv/core';
import type { BrowseSearch } from '#web/features/catalog/browse/browse-search';
import {
  filmShelves,
  type ShelvesIn,
  showShelves,
} from '#web/features/catalog/browse/browse-shelves';
import { genresOf, languagesOf } from '#web/features/catalog/browse/browse-tallies';
import {
  type Browsable,
  filmsIn,
  showsIn,
  type ViewOf,
} from '#web/features/catalog/browse/browse-views';

function drawing<T extends Browsable>(viewOf: ViewOf<T>, shelvesIn: ShelvesIn<T>) {
  return (items: readonly T[], libraries: readonly Library[], search: BrowseSearch): void => {
    const titles = pickedShelf(shelvesIn(items)(libraries), search.library)?.titles ?? items;
    viewOf(titles, search);
    genresOf(titles);
    languagesOf(titles);
  };
}

/** Works out all that Films shows of its titles for `search`, before it opens. */
export const drawFilms = drawing(filmsIn, filmShelves);

/** The same for Series. */
export const drawShows = drawing(showsIn, showShelves);
