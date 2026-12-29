import { DiscoverDetail, DiscoverSeason } from '@kromatv/client/discovery';
import { ShowDetail } from '@kromatv/client/media';
import { expect, it } from 'vitest';
import { createWebTestClient } from '#web/shared/lib/providers/web-runtime.fixture';
import { mergeSeasons } from './title-seasons';

const SHOW_BANNER = '/api/images/show-banner.webp';
const SEASON_BANNER = '/api/images/season-banner.webp';

const ON_DISK = ShowDetail.parse({
  show: {
    id: 's1',
    title: 'Severance',
    year: 2022,
    library: 'tv',
    video: null,
    addedAt: '2026-01-01T00:00:00Z',
    seasonCount: 1,
    episodeCount: 0,
  },
  seasons: [{ number: 1, episodes: [], bannerUrl: SEASON_BANNER }],
  bannerUrl: SHOW_BANNER,
});

const LISTED = DiscoverDetail.parse({
  kind: 'show',
  tmdbId: 95_396,
  title: 'Severance',
  year: 2022,
  posterUrl: null,
  backdropUrl: null,
  overview: null,
  rating: null,
  inLibrary: true,
  localId: 's1',
  requestId: null,
  requestStatus: null,
  requestProgress: null,
  tagline: null,
  genres: [],
  runtimeMin: null,
  seasons: [1, 2].map((season) =>
    DiscoverSeason.parse({
      season,
      name: null,
      episodeCount: 9,
      airDate: null,
      available: false,
      episodesAvailable: 0,
      requested: false,
    }),
  ),
  cast: [],
  crew: [],
  similar: [],
  airStatus: null,
  nextAirDate: null,
});

it('gives a season its own banner, and one with nothing on disk the banner of its show', () => {
  const seasons = mergeSeasons(createWebTestClient({}), ON_DISK, LISTED);

  expect(seasons.map(({ number, bannerUrl }) => [number, bannerUrl])).toEqual([
    [1, SEASON_BANNER],
    [2, SHOW_BANNER],
  ]);
});
