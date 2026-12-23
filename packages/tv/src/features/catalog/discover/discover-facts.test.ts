import { DiscoverDetail, DiscoverEntry, DiscoverSeason } from '@kromatv/client/discovery';
import { createTranslator } from '@kromatv/core';
import { describe, expect, it } from 'vitest';
import { discoverKind, discoverMeta } from '#tv/features/catalog/discover/discover-facts';

const t = createTranslator('en');

const ENTRY = DiscoverEntry.parse({
  kind: 'movie',
  tmdbId: 45_745,
  title: 'Sintel',
  year: 2010,
  posterUrl: null,
  backdropUrl: null,
  overview: null,
  rating: null,
  inLibrary: false,
  localId: null,
  requestId: null,
  requestStatus: null,
  requestProgress: null,
});

const DETAIL = DiscoverDetail.parse({
  ...ENTRY,
  tagline: null,
  genres: ['Fantasy', 'Short'],
  runtimeMin: 75,
  seasons: [],
  cast: [],
  crew: [],
  similar: [],
  airStatus: null,
  nextAirDate: null,
});

const season = (number: number) =>
  DiscoverSeason.parse({
    season: number,
    name: null,
    episodeCount: 8,
    airDate: null,
    available: false,
    episodesAvailable: 0,
    requested: false,
  });

describe('what is said above the name of a title the server has not got', () => {
  it.each([
    ['movie', 'Movie · Not in the library'],
    ['show', 'Show · Not in the library'],
  ] as const)('says a %s is not in the library', (kind, said) => {
    expect(discoverKind(t, { ...ENTRY, kind })).toBe(said);
  });
});

describe('the facts of a title the server has not got', () => {
  it('are its year, its length and its first genre', () => {
    expect(discoverMeta(t, ENTRY, DETAIL)).toBe('2010 · 1h15 · Fantasy');
  });

  it('give a series its number of seasons, not its length', () => {
    const detail = { ...DETAIL, seasons: [season(1)] };

    expect(discoverMeta(t, ENTRY, detail)).toBe('2010 · 1 season · Fantasy');
  });

  it('are its year alone until the details are read', () => {
    expect(discoverMeta(t, ENTRY, null)).toBe('2010');
  });

  it('leave out what nobody knows', () => {
    const detail = { ...DETAIL, runtimeMin: null, genres: [] };

    expect(discoverMeta(t, { ...ENTRY, year: null }, detail)).toBe('');
  });
});
