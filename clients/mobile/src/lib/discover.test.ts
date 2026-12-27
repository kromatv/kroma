import type { KromaClient } from '@kromatv/client';
import type { DiscoverEntry } from '@kromatv/client/discovery';
import { PersonDetailResponse, TmdbCredit } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import { describe, expect, it } from 'vitest';
import { creditCard, discoverCard, providerCredits } from '#mobile/lib/discover';

const t: Translate = (key: string, _vars?: unknown) => key;

const client = {
  media: { artwork: { resolve: (url?: string | null) => url ?? null } },
} as unknown as KromaClient;

const entry = (over: Partial<DiscoverEntry> = {}): DiscoverEntry =>
  ({
    kind: 'movie',
    tmdbId: 45_745,
    title: 'Sintel',
    year: 2010,
    posterUrl: '/art/sintel.jpg',
    ...over,
  }) as unknown as DiscoverEntry;

describe('a title the phone found beyond the library', () => {
  it('opens the discovery page of a film under the route vocabulary', () => {
    expect(discoverCard(entry(), client, 200).route).toBe('/discover/movie/45745');
  });

  it('opens a series under the same vocabulary the discovery routes are spelled in', () => {
    expect(discoverCard(entry({ kind: 'show' }), client, 200).route).toBe('/discover/tv/45745');
  });

  it('says no year for a title nobody dated', () => {
    expect(discoverCard(entry({ year: null }), client, 200).subtitle).toBeUndefined();
  });

  it('keys itself apart from a library card of the same number', () => {
    expect(discoverCard(entry(), client, 200).key).toBe('tmdb:45745');
  });
});

describe("a title from a person's filmography that the library lacks", () => {
  const credit = TmdbCredit.parse({
    tmdbId: 1399,
    title: 'Game of Thrones',
    mediaType: 'tv',
    year: 2011,
    character: 'Jon Snow',
    posterUrl: 'https://image.tmdb.test/got.jpg',
  });

  it('opens its discovery page under the kind the provider spells', () => {
    expect(creditCard(t, client, 200)(credit).route).toBe('/discover/tv/1399');
  });

  it('says the year and the part under its title, keyed apart from a film of the same number', () => {
    const card = creditCard(t, client, 200)(credit);

    expect(card.subtitle).toBe('2011 · Jon Snow');
    expect(card.key).toBe('tmdb:tv:1399');
    expect(card.poster).toBe('https://image.tmdb.test/got.jpg');
  });

  it('says the job held under a title the person worked on', () => {
    const directed = TmdbCredit.parse({
      tmdbId: 438_631,
      title: 'Dune',
      mediaType: 'movie',
      year: 2021,
      job: 'Director',
    });

    expect(creditCard(t, client, 200)(directed).subtitle).toBe('2021 · person.role.director');
  });
});

describe("a person's provider filmography", () => {
  const answer = PersonDetailResponse.parse({
    name: 'Denis Villeneuve',
    credits: [{ tmdbId: 438_631, title: 'Dune', mediaType: 'movie' }],
  });

  it('is not known yet while the provider is asked', () => {
    expect(providerCredits({ isPending: true })).toBeNull();
  });

  it('lists what the provider answered', () => {
    expect(providerCredits({ isPending: false, data: answer })?.map((c) => c.title)).toEqual([
      'Dune',
    ]);
  });

  it('is empty once the lookup failed', () => {
    expect(providerCredits({ isPending: false })).toEqual([]);
  });
});
