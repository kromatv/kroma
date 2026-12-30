// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { mediaItem } from '#tv/shared/media.fixtures';
import { useEpisodeFeed } from './use-episode-feed.hook';

const season = (number: number) => ({
  number,
  episodes: [mediaItem({ id: `s${number}e1`, season: number, episode: 1 })],
});

it('asks for the list again each time a season is chosen, the same one too', () => {
  const seasons = [season(1), season(2)];
  const { result } = renderHook(() => useEpisodeFeed({ seasons, upNext: null }));
  const asked = [result.current.chosen];

  for (const _ of ['first', 'again']) {
    act(() => result.current.onSeason(season(2)));
    asked.push(result.current.chosen);
  }

  expect(new Set(asked).size).toBe(3);
  expect(result.current).toMatchObject({ at: 3, told: 'season' });
});
