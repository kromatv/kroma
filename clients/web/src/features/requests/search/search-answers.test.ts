import type { PersonHit, SearchHit } from '@kromatv/client/media';
import { describe, expect, it } from 'vitest';
import { mediaItem } from '#web/shared/lib/cast/cast.fixture';
import { discoverFilm } from '../requests.fixture';
import { foundNothing, within } from './search-answers';

const LOCAL: SearchHit[] = [{ type: 'movie', item: mediaItem({ id: 'm1' }) }];
const PEOPLE: PersonHit[] = [{ name: 'Denis Villeneuve', titles: 1 }];
const DISCOVER = [discoverFilm()];

const NOTHING = { local: [], people: [], discover: [] };
const EVERYTHING = { local: LOCAL, people: PEOPLE, discover: DISCOVER };

describe('a search', () => {
  it('found nothing when no part of it holds anything', () => {
    expect(foundNothing(NOTHING)).toBe(true);
  });

  it.each([
    { part: 'a title of the library', found: { ...NOTHING, local: LOCAL } },
    { part: 'a person', found: { ...NOTHING, people: PEOPLE } },
    { part: 'a title to discover', found: { ...NOTHING, discover: DISCOVER } },
  ])('found something with $part alone', ({ found }) => {
    expect(foundNothing(found)).toBe(false);
  });
});

describe('the part of a search a scope lets through', () => {
  it('is everything when the scope is not narrowed', () => {
    expect(within(EVERYTHING, 'all')).toEqual(EVERYTHING);
  });

  it('is the library and its people', () => {
    expect(within(EVERYTHING, 'library')).toEqual({ ...EVERYTHING, discover: [] });
  });

  it('is what could be requested', () => {
    expect(within(EVERYTHING, 'discover')).toEqual({ ...NOTHING, discover: DISCOVER });
  });
});
