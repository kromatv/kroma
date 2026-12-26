import { describe, expect, it } from 'vitest';
import { memoryStore } from './memory-store.fixture';
import { everyTaken, keepTaken, takenFor } from './taken';

const MOTHER = { serverUrl: 'https://attic', userId: 'u1' };
const SON = { serverUrl: 'https://attic', userId: 'u2' };
const ELSEWHERE = { serverUrl: 'https://cellar', userId: 'u1' };

describe('the titles the phone took by itself', () => {
  it('are kept apart for each account of each server', () => {
    const store = memoryStore();

    keepTaken(store, MOTHER, ['a', 'b']);
    keepTaken(store, SON, ['b']);
    keepTaken(store, ELSEWHERE, ['c']);

    const owners = [MOTHER, SON, ELSEWHERE];
    expect(owners.map((owner) => takenFor(everyTaken(store), owner))).toEqual([
      ['a', 'b'],
      ['b'],
      ['c'],
    ]);
  });

  it('are replaced for one account and left for the others', () => {
    const store = memoryStore();
    keepTaken(store, MOTHER, ['a', 'b']);
    keepTaken(store, SON, ['b']);

    keepTaken(store, MOTHER, ['d']);

    expect(takenFor(everyTaken(store), MOTHER)).toEqual(['d']);
    expect(takenFor(everyTaken(store), SON)).toEqual(['b']);
  });

  it('are none for nobody', () => {
    const store = memoryStore();
    keepTaken(store, MOTHER, ['a']);

    expect(takenFor(everyTaken(store), null)).toEqual([]);
  });

  it.each(['not json', '{"a":1}', '[{"itemId":3}]'])('read as none from %s', (text) => {
    const store = memoryStore();
    store.setItem('kroma.downloads.ahead', text);

    expect(everyTaken(store)).toEqual([]);
  });

  it('are none where the device keeps nothing', () => {
    keepTaken(null, MOTHER, ['a']);

    expect(everyTaken(null)).toEqual([]);
  });
});
