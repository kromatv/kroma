import { expect, it } from 'vitest';
import { episodeOf } from '#web/features/catalog/detail/title-stage.fixture';
import { episodeName, placedName } from './episode-name';

it('names an episode after its own title, or its show while it has none', () => {
  expect(episodeName(episodeOf(1, 2))).toBe('Part 1.2');
  expect(episodeName({ ...episodeOf(1, 2), episodeTitle: null })).toBe('Severance');
});

it('puts the place of an episode in its show before its name', () => {
  expect(placedName(episodeOf(1, 2))).toBe('S01E02 · Part 1.2');
  expect(placedName(episodeOf(12, 104))).toBe('S12E104 · Part 12.104');
});

it.each([{ season: null }, { episode: null }])('names an episode alone with %j', (unknown) => {
  expect(placedName({ ...episodeOf(1, 2), ...unknown })).toBe('Part 1.2');
});
