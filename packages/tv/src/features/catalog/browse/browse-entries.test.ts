import { describe, expect, it } from 'vitest';
import {
  type Library,
  type LibraryEntry,
  libraryEntries,
  narrowEntries,
  sectionLibrary,
  sortEntries,
} from '#tv/features/catalog/browse/browse-entries';
import { mediaCard, metadata, show } from '#tv/shared/media.fixtures';

const film = (title: string, over: Parameters<typeof mediaCard>[0] = {}) =>
  mediaCard({ id: title, title, ...over });
const series = (title: string, over: Parameters<typeof show>[0] = {}) =>
  show({ id: title, title, ...over });

const HORROR = metadata({ genres: ['Horror'] });

const LIBRARY: Library = {
  movies: [
    film('Up', { audioLanguages: ['eng'] }),
    film('Alien', { metadata: HORROR, audioLanguages: ['fra'] }),
  ],
  shows: [{ ...series('From', { metadata: HORROR }), audioLanguages: ['eng'] }, series('Andor')],
};
const LIST = new Set(['Alien', 'Andor']);

const inSection = (kind: 'films' | 'series' | 'mylist') =>
  sectionLibrary(kind, LIBRARY, (id) => LIST.has(id));

const titles = (entries: readonly LibraryEntry[]) => entries.map(({ item }) => item.title);

const EVERYTHING = { genre: undefined, languages: {}, sort: 'title' } as const;

describe('what a browse section holds', () => {
  it.each([
    ['films', ['Up', 'Alien']],
    ['series', ['From', 'Andor']],
    ['mylist', ['Alien', 'Andor']],
  ] as const)('%s', (kind, held) => {
    expect(titles(libraryEntries(inSection(kind)))).toEqual(held);
  });

  it('says of each title whether it is a film or a series', () => {
    const entries = libraryEntries(inSection('mylist'));

    expect(entries.map(({ kind }) => kind)).toEqual(['movie', 'show']);
  });
});

describe('the titles the filters keep', () => {
  it('are all of them without a filter, the films first and each kind in order', () => {
    expect(titles(narrowEntries(LIBRARY, EVERYTHING))).toEqual(['Alien', 'Up', 'Andor', 'From']);
  });

  it('are those of the genre picked', () => {
    expect(titles(narrowEntries(LIBRARY, { ...EVERYTHING, genre: 'horror' }))).toEqual([
      'Alien',
      'From',
    ]);
  });

  it('are those heard in the language picked', () => {
    const languages = { audio: 'en' };

    expect(titles(narrowEntries(LIBRARY, { ...EVERYTHING, languages }))).toEqual(['Up', 'From']);
  });

  it('leave the library in the order it came in', () => {
    narrowEntries(LIBRARY, EVERYTHING);

    expect(titles(libraryEntries(LIBRARY))).toEqual(['Up', 'Alien', 'From', 'Andor']);
  });

  it('meet every filter at once', () => {
    const picks = { ...EVERYTHING, genre: 'horror', languages: { audio: 'en' } };

    expect(titles(narrowEntries(LIBRARY, picks))).toEqual(['From']);
  });
});

describe('the titles in order', () => {
  it('mix films and series, and leave the list given as it was', () => {
    const all = libraryEntries(inSection('mylist'));
    const given = [...all].reverse();

    expect(titles(sortEntries(given, 'title'))).toEqual(['Alien', 'Andor']);
    expect(titles(given)).toEqual(['Andor', 'Alien']);
  });
});
