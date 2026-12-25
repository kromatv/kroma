import { describe, expect, it } from 'vitest';
import { episode, film, proposed } from './cleanup.fixture';
import { bySeason, freedBy, heldBy, proposalGroups } from './proposal-groups';

describe('proposalGroups', () => {
  it('gathers the episodes of one show and leaves each film alone', () => {
    const groups = proposalGroups([
      proposed(episode('Dark', 1)),
      proposed(film('Heat')),
      proposed(episode('Dark', 2)),
    ]);

    expect(groups.map(({ key, rows }) => [key, rows.length])).toEqual([
      ['show-Dark', 2],
      ['film-Heat', 1],
    ]);
  });

  it('puts what frees the most first, then goes by title', () => {
    const groups = proposalGroups([
      proposed(film('Heat'), { frees: 1 }),
      proposed(film('Alien'), { frees: 1 }),
      proposed(film('Dune'), { frees: 9 }),
    ]);

    expect(groups.map(({ head }) => head.title.title)).toEqual(['Dune', 'Alien', 'Heat']);
  });

  it('adds up a show and dates it from the episode watched last', () => {
    const [show] = proposalGroups([
      proposed(episode('Dark', 1), { size: 5, frees: 5, lastPlayed: 10 }),
      proposed(episode('Dark', 2), { size: 7, frees: 3, lastPlayed: 40 }),
    ]);

    expect(show).toMatchObject({ frees: 8, held: 4, lastPlayed: 40 });
  });
});

describe('the space of a choice', () => {
  it('counts what removing gives back apart from what a download holds', () => {
    const chosen = [
      proposed(film('Heat'), { size: 10, frees: 0 }),
      proposed(film('Dune'), { size: 6, frees: 6 }),
    ];

    expect([freedBy(chosen), heldBy(chosen)]).toEqual([6, 10]);
  });
});

describe('bySeason', () => {
  it('keeps the specials, which have no season, in a group of their own', () => {
    const seasons = bySeason([
      proposed(episode('Dark', 1, { season: null })),
      proposed(episode('Dark', 1)),
      proposed(episode('Dark', 2)),
    ]);

    expect(seasons.map(({ key, rows }) => [key, rows.length])).toEqual([
      ['0', 1],
      ['1', 2],
    ]);
  });
});
