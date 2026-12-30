import { UserId } from '@kromatv/client/accounts';
import { describe, expect, it } from 'vitest';
import { isSearched, peopleNamed } from '#app/features/together/people-search';

const people = (...names: string[]) =>
  names.map((name, at) => ({ userId: UserId.parse(`u-${at}`), name, avatarUrl: null }));

const crowd = (count: number) => people(...Array.from({ length: count }, (_, at) => `P${at}`));

const named = (query: string) =>
  peopleNamed(people('Loïc Rosset', 'Ana', 'Zoé'), query).map(({ name }) => name);

describe('isSearched', () => {
  it('leaves sixteen people to be read at a glance', () => {
    expect(isSearched(crowd(16))).toBe(false);
  });

  it('searches a list of seventeen', () => {
    expect(isSearched(crowd(17))).toBe(true);
  });

  it('searches nothing before the list is known', () => {
    expect(isSearched(undefined)).toBe(false);
  });
});

describe('peopleNamed', () => {
  it('finds a person whatever the case and the accents', () => {
    expect(named('zoe')).toEqual(['Zoé']);
  });

  it('finds a person by the second word of their name', () => {
    expect(named('ros')).toEqual(['Loïc Rosset']);
  });

  it('keeps everyone in their order while nothing is typed', () => {
    expect(named('')).toEqual(['Loïc Rosset', 'Ana', 'Zoé']);
  });

  it('finds nobody under a name no one has', () => {
    expect(named('xyz')).toEqual([]);
  });
});
