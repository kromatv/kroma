import { describe, expect, it } from 'vitest';
import { peekOf, upNextSections } from './up-next-sections';
import { episode, recommendation } from './up-next-sheet.fixtures';

const EPISODES = [0, 1, 2, 3].map(episode);
const NEXT = { nextEpisodes: EPISODES, recommendations: [0, 1].map(recommendation) };

const ids = (rows: readonly (readonly { id: string }[])[]) =>
  rows.map((row) => row.map(({ id }) => id));

describe('upNextSections', () => {
  it('lists the next episodes before the recommendations, as many to a line as it is told', () => {
    const [first, second] = upNextSections(NEXT, 3);

    expect(first?.title).toBe('player.nextEpisodes');
    expect(ids(first?.rows ?? [])).toEqual([['ep-0', 'ep-1', 'ep-2'], ['ep-3']]);
    expect(second?.title).toBe('player.recommendations');
    expect(ids(second?.rows ?? [])).toEqual([['rec-0', 'rec-1']]);
  });

  it('gives each title a line of its own on a phone', () => {
    const [first] = upNextSections(NEXT, 1);

    expect(ids(first?.rows ?? [])).toEqual([['ep-0'], ['ep-1'], ['ep-2'], ['ep-3']]);
  });

  it('leaves out a group with nothing in it', () => {
    const sections = upNextSections({ ...NEXT, nextEpisodes: [] }, 3);

    expect(sections.map(({ title }) => title)).toEqual(['player.recommendations']);
  });

  it('has nothing to list when nothing comes next', () => {
    expect(upNextSections({ nextEpisodes: [], recommendations: [] }, 3)).toEqual([]);
  });
});

describe('peekOf', () => {
  it('keeps the first line of the first group', () => {
    const peek = peekOf(upNextSections(NEXT, 3));

    expect(peek.map(({ rows }) => ids(rows))).toEqual([[['ep-0', 'ep-1', 'ep-2']]]);
  });

  it('is empty when there is no group', () => {
    expect(peekOf([])).toEqual([]);
  });
});
