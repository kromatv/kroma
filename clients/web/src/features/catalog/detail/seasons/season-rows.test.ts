import { describe, expect, it } from 'vitest';
import {
  episodeOf,
  heldSeason,
  wantedSeason,
} from '#web/features/catalog/detail/title-stage.fixture';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { countedEpisodes, isOpen, seasonRows, type ViewedSeason } from './season-rows';

const lines = (viewed: ViewedSeason) =>
  seasonRows(viewed).map(({ number, held }) => (held ? `${number}: ${held.id}` : `${number}: gap`));

describe('the lines of a season', () => {
  it('put the episodes on disk and the gaps between them in order', () => {
    const season = wantedSeason(1, {
      episodeCount: 3,
      episodes: [episodeOf(1, 3), episodeOf(1, 1)],
    });

    expect(lines({ season, canRequest: true })).toEqual(['1: s1e1', '2: gap', '3: s1e3']);
  });

  it('keep the gaps from a viewer who cannot ask for them', () => {
    const season = wantedSeason(1, { episodeCount: 3, episodes: [episodeOf(1, 2)] });

    expect(lines({ season, canRequest: false })).toEqual(['2: s1e2']);
  });

  it('list no gap in a season that is all here', () => {
    const season = heldSeason(1, { episodeCount: 9 });

    expect(lines({ season, canRequest: true })).toEqual(['1: s1e1']);
  });

  it('keep an episode numbered past the ones TMDB lists', () => {
    const season = wantedSeason(1, { episodeCount: 1, episodes: [episodeOf(1, 4)] });

    expect(lines({ season, canRequest: true })).toEqual(['1: gap', '4: s1e4']);
  });

  it('leave out an episode with no number', () => {
    const season = heldSeason(1, { episodes: [mediaItem({ kind: 'episode', season: 1 })] });

    expect(lines({ season, canRequest: true })).toEqual([]);
  });
});

describe('the count over the lines', () => {
  const season = wantedSeason(1, { episodeCount: 8, episodes: [episodeOf(1, 1)] });

  it('is of the whole season when its gaps are listed', () => {
    expect(countedEpisodes({ season, canRequest: true })).toBe(8);
  });

  it('is of the episodes on disk when they are not', () => {
    expect(countedEpisodes({ season, canRequest: false })).toBe(1);
    expect(countedEpisodes({ season: heldSeason(1, { episodeCount: 8 }), canRequest: true })).toBe(
      1,
    );
  });

  it('is of the episodes on disk while TMDB does not say how many there are', () => {
    const unknown = { ...season, episodeCount: 0 };

    expect(countedEpisodes({ season: unknown, canRequest: true })).toBe(1);
  });
});

it('leaves open only a season with something missing that nobody asked for', () => {
  expect(isOpen(wantedSeason(1))).toBe(true);
  expect(isOpen(wantedSeason(1, { requested: true }))).toBe(false);
  expect(isOpen(heldSeason(1))).toBe(false);
});
