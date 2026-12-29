import type { SearchCard } from '@kromatv/client/media';
import { mediaCard, mediaShow, metadata } from '@kromatv/client/test';
import { describe, expect, it } from 'vitest';
import { mergedHits } from './merged-hits';

const film = (id: string, tmdbId = 0): SearchCard => ({
  type: 'movie',
  item: mediaCard(id, { metadata: metadata({ tmdbId }) }),
});
const show = (id: string, tmdbId = 0): SearchCard => ({
  type: 'show',
  show: mediaShow(id, { metadata: metadata({ tmdbId }) }),
});
const episode = (id: string, tmdbId: number): SearchCard => ({
  type: 'episode',
  item: mediaCard(id, { metadata: metadata({ tmdbId }) }),
});
const ids = (hits: SearchCard[]) =>
  hits.map((hit) => (hit.type === 'show' ? hit.show.id : hit.item.id));

describe('what a search found on the phone and on its server', () => {
  it('keeps the place of what the phone found, and ends with what only the server did', () => {
    const merged = mergedHits([film('a', 1), film('b', 2)], [film('c', 3), film('b', 2)]);

    expect(ids(merged)).toEqual(['a', 'b', 'c']);
  });

  it('opens a title on the copy the server chose', () => {
    const merged = mergedHits([show('half', 7), film('b', 2)], [show('whole', 7)]);

    expect(ids(merged)).toEqual(['whole', 'b']);
  });

  it('shows once a title the phone holds twice, as its first copy', () => {
    expect(ids(mergedHits([film('one', 7), film('two', 7)], []))).toEqual(['one']);
  });

  it('never takes a film for the show of the same number, nor an episode for its show', () => {
    const merged = mergedHits(
      [film('film', 7), show('show', 7)],
      [episode('e1', 7), episode('e2', 7)],
    );

    expect(ids(merged)).toEqual(['film', 'show', 'e1', 'e2']);
  });

  it('tells apart the titles no provider knows', () => {
    const merged = mergedHits([film('home video')], [film('other video'), film('home video')]);

    expect(ids(merged)).toEqual(['home video', 'other video']);
  });
});
