import { expect, it } from 'vitest';
import type { KeptQuery } from './kept-queries';
import { rereadQueries } from './reread-queries';

const BASE = 'https://kroma.test';
const NOW = 1_800_000_000_000;

const keptAt = (path: readonly unknown[], data: unknown): KeptQuery => ({
  key: ['kroma', BASE, ...path],
  data,
  at: NOW,
});

const HOME = ['media', 'homeCards', { layouts: ['hero'] }];
const LIST = keptAt(['playback', 'myList'], ['m1']);

it('gives a kept answer the fields that this version added', async () => {
  const section = { id: 'new', title: 'New', layout: 'rail', notes: {}, items: [] };

  const [home] = await rereadQueries([keptAt(HOME, [section])], BASE);

  expect(home).toEqual(keptAt(HOME, [{ ...section, arrivals: {} }]));
});

it('leaves out an answer that no longer fits, and keeps the ones around it', async () => {
  const kept = [LIST, keptAt(HOME, [{ id: 'new' }]), keptAt(['media', 'libraries'], [])];

  const reread = await rereadQueries(kept, BASE);

  expect(reread).toEqual([LIST, keptAt(['media', 'libraries'], [])]);
});

it.each([
  ['media', 'gone'],
  ['gone', 'list'],
  ['media'],
  ['media', 'titleEdits', 'gone', 'm1'],
  ['baseUrl', 'length'],
])('leaves out an answer that nothing asks for any more: %s %s', async (...path) => {
  expect(await rereadQueries([keptAt(path, []), LIST], BASE)).toEqual([LIST]);
});

it('hands a read its own arguments, and keeps an answer of nothing', async () => {
  const nothing = keptAt(['playback', 'itemProgress', 'm1'], null);

  expect(await rereadQueries([nothing], BASE)).toEqual([nothing]);
});

it("passes a key of the app's own, and one of another server, as it is", async () => {
  const own = [
    { key: ['chosenTracks', 'm1'], data: { subtitle: 'off' }, at: NOW },
    { key: ['kroma', 'https://other.test', 'media', 'libraries'], data: 'any', at: NOW },
  ];

  expect(await rereadQueries(own, BASE)).toEqual(own);
});
