import { describe, expect, it } from 'vitest';
import {
  canSearch,
  defaultTarget,
  type FreeSearch,
  type FreeTarget,
  needsEpisode,
  needsSeason,
  queryPreview,
  scopeOf,
} from './free-search-target';

const search = (target: FreeTarget, fields: Partial<FreeSearch> = {}): FreeSearch => ({
  query: 'Alien: Earth',
  target,
  season: '',
  episode: '',
  ...fields,
});

describe('defaultTarget', () => {
  it('opens a film request on films and a show on a season', () => {
    expect(defaultTarget('movie')).toBe('movie');
    expect(defaultTarget('show')).toBe('season');
  });
});

describe('what each target asks for', () => {
  it('wants no number for a film', () => {
    expect(needsSeason('movie')).toBe(false);
    expect(needsEpisode('movie')).toBe(false);
  });

  it('wants a season for a season, and both for an episode', () => {
    expect(needsSeason('season')).toBe(true);
    expect(needsEpisode('season')).toBe(false);
    expect(needsSeason('episode')).toBe(true);
    expect(needsEpisode('episode')).toBe(true);
  });
});

describe('scopeOf', () => {
  it('drops numbers the target does not ask for, however they were left', () => {
    const left = { season: '2', episode: '5' };

    expect(scopeOf(search('movie', left))).toEqual({ season: null, episode: null });
    expect(scopeOf(search('season', left))).toEqual({ season: 2, episode: null });
    expect(scopeOf(search('episode', left))).toEqual({ season: 2, episode: 5 });
  });

  it('keeps season 0, which is the specials', () => {
    expect(scopeOf(search('season', { season: ' 0 ' }))).toEqual({ season: 0, episode: null });
  });

  it.each(['', 'abc', '-3', '-1'])('reads "%s" as no number', (season) => {
    expect(scopeOf(search('season', { season }))).toEqual({ season: null, episode: null });
  });
});

describe('queryPreview', () => {
  it('shows the text alone for a film', () => {
    expect(queryPreview(search('movie', { query: ' Heat ', season: '1' }))).toBe('Heat');
  });

  it('tags the season, and the episode when there is one', () => {
    expect(queryPreview(search('season', { season: '1' }))).toBe('Alien: Earth S01');
    expect(queryPreview(search('episode', { season: '1', episode: '6' }))).toBe(
      'Alien: Earth S01E06',
    );
  });

  it('says nothing at all until something is typed', () => {
    expect(queryPreview(search('season', { query: '   ', season: '1' }))).toBe('');
  });
});

describe('canSearch', () => {
  it('needs text', () => {
    expect(canSearch(search('movie', { query: '  ' }))).toBe(false);
    expect(canSearch(search('movie'))).toBe(true);
  });

  it('refuses a season search with no season, which is a film search mislabelled', () => {
    expect(canSearch(search('season'))).toBe(false);
    expect(canSearch(search('season', { season: '1' }))).toBe(true);
  });

  it('refuses an episode search missing either number', () => {
    expect(canSearch(search('episode', { season: '1' }))).toBe(false);
    expect(canSearch(search('episode', { episode: '6' }))).toBe(false);
    expect(canSearch(search('episode', { season: '1', episode: '6' }))).toBe(true);
  });
});
