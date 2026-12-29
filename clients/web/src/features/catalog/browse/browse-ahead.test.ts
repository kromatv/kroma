import { type Library, LibraryId } from '@kromatv/client/media';
import { expect, it, vi } from 'vitest';
import { filmCard } from '#web/features/catalog/catalog-stage.fixture';
import { drawFilms } from './browse-ahead';
import { filmShelves } from './browse-shelves';
import { genresOf } from './browse-tallies';
import { filmsIn } from './browse-views';

vi.mock('./browse-tallies', { spy: true });

const KIDS = LibraryId.parse('kids');

const library = (id: LibraryId): Library => ({
  id,
  name: id,
  kind: 'movies',
  path: '/',
  itemCount: 1,
});

const LIBRARIES = [library(LibraryId.parse('films')), library(KIDS)];

const FILMS = [
  { ...filmCard('Alien'), library: LibraryId.parse('films') },
  { ...filmCard('Up'), library: KIDS },
];

it('works out the library the page opens on, which the page then finds done', () => {
  const search = { library: KIDS };

  drawFilms(FILMS, LIBRARIES, search);
  const shelf = filmShelves(FILMS)(LIBRARIES).find(({ id }) => id === KIDS);

  expect(shelf?.titles).toEqual([FILMS[1]]);
  expect(genresOf).toHaveBeenCalledExactlyOnceWith(shelf?.titles);
  expect(filmsIn(shelf?.titles ?? [], search).titles).toEqual([FILMS[1]]);
});
