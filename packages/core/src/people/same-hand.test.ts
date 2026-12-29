import type { SearchHit } from '@kromatv/client/media';
import { mediaItem, mediaShow, metadata } from '@kromatv/client/test';
import { describe, expect, it } from 'vitest';
import { entryId } from '../catalog/home-entry';
import { alsoDirected } from './same-hand';

const MANN = { name: 'Michael Mann' };

const madeBy = (name: string, job = 'Director') =>
  metadata({ crew: [{ name, job, profileUrl: null }] });

const film = (id: string, of = madeBy(MANN.name)): SearchHit => ({
  type: 'movie',
  item: mediaItem(id, { metadata: of }),
});

const others = (...hits: SearchHit[]) => alsoDirected(hits, MANN, 'heat').map(entryId);

describe('what else a director directed', () => {
  it('leaves out the title on screen and what they only produced', () => {
    const produced = film('ferrari', madeBy(MANN.name, 'Producer'));

    expect(others(film('heat'), film('ali'), produced)).toEqual(['ali']);
  });

  it('keeps a title that says nothing of its crew, or nothing at all', () => {
    const unknown: SearchHit = { type: 'movie', item: mediaItem('blackhat', { metadata: null }) };

    expect(others(film('thief', metadata({ crew: null })), unknown)).toEqual(['thief', 'blackhat']);
  });

  it('takes in the series they directed, and none of their episodes', () => {
    const tokyo = mediaShow('tokyo', { metadata: madeBy(MANN.name) });

    const pilot: SearchHit = { type: 'episode', item: mediaItem('pilot') };

    expect(others({ type: 'show', show: tokyo }, pilot)).toEqual(['tokyo']);
  });
});
