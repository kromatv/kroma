import { expect, it } from 'vitest';
import { draftOf, editOf, namesShown } from './title-info-draft';

const NOTHING = {
  title: null,
  originalTitle: null,
  sortTitle: null,
  tagline: null,
  overview: null,
  year: null,
  released: null,
  genres: null,
  directors: null,
  studios: null,
  countries: null,
  tags: null,
  originalLanguage: null,
  runtime: null,
  contentRating: null,
};

it('shows nothing in the form for a title that follows the provider', () => {
  expect(draftOf(NOTHING)).toEqual({
    title: '',
    originalTitle: '',
    sortTitle: '',
    tagline: '',
    overview: '',
    released: '',
    runtime: '',
    genres: null,
    directors: null,
    studios: null,
    countries: null,
    tags: null,
    originalLanguage: '',
    contentRating: '',
  });
});

it('holds the genres, the directors, the studios, the countries and the tags as names, and sends them back', () => {
  const edit = {
    title: 'Heat',
    originalTitle: 'Heat',
    sortTitle: 'Heat (1995)',
    tagline: 'A Los Angeles crime saga',
    overview: 'Two men.',
    year: 1995,
    released: null,
    genres: ['Crime', 'Drama'],
    directors: ['Michael Mann', 'Jane Doe'],
    studios: ['Forward Pass', 'Regency Enterprises'],
    countries: ['US', 'France'],
    tags: ['Christmas'],
    originalLanguage: 'en',
    runtime: 170,
    contentRating: 'FR-12',
  };

  const draft = draftOf(edit);

  expect(draft).toEqual({
    title: 'Heat',
    originalTitle: 'Heat',
    sortTitle: 'Heat (1995)',
    tagline: 'A Los Angeles crime saga',
    overview: 'Two men.',
    released: '1995',
    runtime: '170',
    genres: ['Crime', 'Drama'],
    directors: ['Michael Mann', 'Jane Doe'],
    studios: ['Forward Pass', 'Regency Enterprises'],
    countries: ['US', 'France'],
    tags: ['Christmas'],
    originalLanguage: 'en',
    contentRating: 'FR-12',
  });
  expect(editOf(draft)).toEqual(edit);
});

it('shows the release date in place of its year, and sends it alone', () => {
  const edit = { ...NOTHING, year: 1995, released: '1995-12-15' };

  const draft = draftOf(edit);

  expect(draft.released).toBe('1995-12-15');
  expect(editOf(draft)).toEqual({ ...NOTHING, released: '1995-12-15' });
});

it('hands every field left blank back to the provider', () => {
  const draft = {
    title: '  ',
    originalTitle: ' ',
    sortTitle: ' ',
    tagline: '  ',
    overview: '',
    released: ' ',
    runtime: '',
    genres: [' ', ''],
    directors: [],
    studios: null,
    countries: [' '],
    tags: [],
    originalLanguage: ' ',
    contentRating: ' ',
  };

  expect(editOf(draft)).toEqual(NOTHING);
});

it('keeps each field trimmed', () => {
  const draft = {
    title: ' Heat ',
    originalTitle: ' Das Boot ',
    sortTitle: '',
    tagline: ' A Los Angeles crime saga ',
    overview: ' Two men. ',
    released: ' 1995 ',
    runtime: '0',
    genres: [' Crime ', 'Drama '],
    directors: [' Michael Mann '],
    studios: [' A24 ', ' '],
    countries: [' FR '],
    tags: [' Christmas ', ''],
    originalLanguage: ' fr ',
    contentRating: ' 12 ',
  };

  expect(editOf(draft)).toEqual({
    title: 'Heat',
    originalTitle: 'Das Boot',
    sortTitle: null,
    tagline: 'A Los Angeles crime saga',
    overview: 'Two men.',
    year: 1995,
    released: null,
    genres: ['Crime', 'Drama'],
    directors: ['Michael Mann'],
    studios: ['A24'],
    countries: ['FR'],
    tags: ['Christmas'],
    originalLanguage: 'fr',
    runtime: null,
    contentRating: '12',
  });
});

it('shows the names held, else those the page shows', () => {
  const page = ['Crime', 'Drama'];

  expect(namesShown(['Thriller'], { page, wasWritten: false })).toEqual(['Thriller']);
  expect(namesShown(null, { page, wasWritten: false })).toEqual(page);
});

it('shows no name for a list written and then reset, as the page still shows what was written', () => {
  expect(namesShown(null, { page: ['Thriller'], wasWritten: true })).toEqual([]);
});
