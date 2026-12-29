import { describe, expect, it } from 'vitest';
import { genresOf, languagesOf } from './browse-tallies';
import { type Browsable, browseViews } from './browse-views';

const film = (title: string, rating: number, over: Partial<Browsable> = {}) => ({
  id: title.toLowerCase(),
  title,
  year: 2020,
  addedAt: `2026-01-0${rating}T00:00:00Z`,
  backdrop: `/api/items/${title}/backdrop`,
  metadata: { genres: ['Drama'], rating, releaseDate: null },
  audioLanguages: ['eng'],
  subtitleLanguages: ['fre'],
  ...over,
});

const FILMS: Browsable[] = [
  film('Arrival', 2, { audioLanguages: ['fre'] }),
  film('Brazil', 3, { backdrop: null }),
  film('Contact', 1),
];

const ids = (titles: readonly Browsable[]) => titles.map(({ id }) => id);

describe('the view of a catalogue', () => {
  it('is its titles, the last added first, and the best rated that have artwork', () => {
    const { sort, titles, featured, marks, letters } = browseViews()(FILMS, {});

    expect({ sort, titles: ids(titles), featured: ids(featured), marks }).toEqual({
      sort: 'added',
      titles: ['brazil', 'arrival', 'contact'],
      featured: ['arrival', 'contact'],
      marks: [],
    });
    expect([...letters]).toEqual(['A', 'B', 'C']);
  });

  it('says where each letter starts in the order of the titles', () => {
    const { titles, marks } = browseViews()(FILMS, { sort: 'title' });

    expect(ids(titles)).toEqual(['arrival', 'brazil', 'contact']);
    expect(marks.map(({ letter }) => letter)).toEqual(['A', 'B', 'C']);
  });

  it('is of the titles the filters keep, artwork and letters included', () => {
    const { titles, featured, letters } = browseViews()(FILMS, { audio: 'fr' });

    expect([ids(titles), ids(featured), [...letters]]).toEqual([['arrival'], ['arrival'], ['A']]);
  });

  it('is worked out once for what is asked of a list', () => {
    const viewOf = browseViews();

    const views = [viewOf(FILMS, {}), viewOf(FILMS, { sort: 'added' }), viewOf([...FILMS], {})];

    expect(views[1]).toBe(views[0]);
    expect(views[2]).not.toBe(views[0]);
  });

  it('is held for the last few askings alone', () => {
    const viewOf = browseViews();
    const first = viewOf(FILMS, {});

    ['en', 'fr', 'de', 'it', 'es', 'pt', 'nl', 'ja'].forEach((audio) => viewOf(FILMS, { audio }));

    expect(viewOf(FILMS, {})).not.toBe(first);
  });
});

it('tallies the genres and the languages of a list once', () => {
  const languages = languagesOf(FILMS);

  expect(genresOf(FILMS)).toBe(genresOf(FILMS));
  expect(languagesOf(FILMS)).toBe(languages);
  expect(languages.audio).not.toEqual(languages.subtitles);
});
