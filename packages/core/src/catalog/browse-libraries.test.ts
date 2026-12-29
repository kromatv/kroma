import { LibraryId } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import { libraryChoices, pickedShelf, shelvesOf } from './browse-libraries';

const FILMS = LibraryId.parse('films');
const KIDS = LibraryId.parse('kids');
const SHOWS = LibraryId.parse('shows');

const LIBRARIES = [
  { id: FILMS, name: 'Films' },
  { id: KIDS, name: 'Kids' },
  { id: SHOWS, name: 'Shows' },
];

const title = (id: string, library: LibraryId) => ({ id, library });

const TITLES = [title('up', KIDS), title('alien', FILMS), title('heat', FILMS)];

describe('shelvesOf', () => {
  it('files each title under its library, in the order the server lists them', () => {
    const shelves = shelvesOf(TITLES, LIBRARIES);

    expect(shelves).toEqual([
      { id: FILMS, name: 'Films', titles: [title('alien', FILMS), title('heat', FILMS)] },
      { id: KIDS, name: 'Kids', titles: [title('up', KIDS)] },
    ]);
  });

  it('is empty while one library holds every title, since there is nothing to choose', () => {
    const alone = [title('alien', FILMS), title('heat', FILMS)];

    expect(shelvesOf(alone, LIBRARIES)).toEqual([]);
    expect(shelvesOf([], LIBRARIES)).toEqual([]);
  });

  it('counts only the libraries the server names', () => {
    const unnamed = [title('alien', FILMS), title('lost', LibraryId.parse('gone'))];

    expect(shelvesOf(unnamed, LIBRARIES)).toEqual([]);
    expect(shelvesOf(TITLES, [])).toEqual([]);
  });
});

describe('pickedShelf', () => {
  it('finds the library picked, and none for one the page has no title of', () => {
    const shelves = shelvesOf(TITLES, LIBRARIES);

    expect(pickedShelf(shelves, 'kids')?.titles).toEqual([title('up', KIDS)]);
    expect(pickedShelf(shelves, 'shows')).toBeUndefined();
    expect(pickedShelf(shelves, undefined)).toBeUndefined();
  });
});

describe('libraryChoices', () => {
  it('names each library, with how many titles it gives the page as its note', () => {
    const choices = libraryChoices(shelvesOf(TITLES, LIBRARIES));

    expect(choices).toEqual([
      { value: 'films', label: 'Films', note: '2' },
      { value: 'kids', label: 'Kids', note: '1' },
    ]);
  });
});
