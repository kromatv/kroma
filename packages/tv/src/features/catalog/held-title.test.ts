import { describe, expect, it } from 'vitest';
import { mediaCard, mediaItem, show } from '#tv/shared/media.fixtures';
import { heldEntry, heldFacts, isEpisode } from './held-title';

const DUNE = mediaCard({ id: 'm1', title: 'Dune' });
const SILO = show({ id: 's1', title: 'Silo' });
const HOLSTON = mediaItem({
  id: 'e2',
  title: 'Holston',
  kind: 'episode',
  showTitle: 'Silo',
  season: 1,
  episode: 2,
});
const HALF_SEEN = mediaItem({ id: 'm2', title: 'Alien', kind: 'movie' });

describe('what a held OK is on', () => {
  it.each([
    ['a film', { kind: 'movie', item: DUNE }, false],
    ['a series', { kind: 'show', item: SILO }, false],
    ['a film being watched', { kind: 'resume', item: HALF_SEEN, progress: 0.4 }, false],
    ['an episode being watched', { kind: 'resume', item: HOLSTON, progress: 0.4 }, true],
    ['an episode of a list', { kind: 'episode', item: HOLSTON }, true],
  ] as const)('knows whether %s is an episode', (_, held, episode) => {
    expect(isEpisode(held)).toBe(episode);
  });

  it('is listed as a series only when it is one', () => {
    expect(heldEntry({ kind: 'show', item: SILO })).toEqual({ type: 'show', show: SILO });
    expect(heldEntry({ kind: 'movie', item: DUNE })).toEqual({ type: 'movie', item: DUNE });
    expect(heldEntry({ kind: 'episode', item: HOLSTON })).toEqual({ type: 'movie', item: HOLSTON });
  });

  it('says the series and the place of an episode, and nothing of a film or a series', () => {
    expect(heldFacts({ kind: 'episode', item: HOLSTON })).toBe('Silo · S01E02');
    expect(heldFacts({ kind: 'resume', item: HALF_SEEN, progress: 0.4 })).toBe('');
    expect(heldFacts({ kind: 'movie', item: DUNE })).toBe('');
    expect(heldFacts({ kind: 'show', item: SILO })).toBe('');
  });
});
