import { expect, it } from 'vitest';
import { tmdbArt } from './art-url';

it.each([
  ['https://image.tmdb.org/t/p/w500/a b.jpg?w=9#top', 'https://image.tmdb.org/t/p/w500/a%20b.jpg'],
  ['http://image.tmdb.org/a.jpg', null],
  ['https://image.tmdb.org.evil.test/a.jpg', null],
  ['a.jpg', null],
  [null, null],
])('reads the poster address %s as %s', (raw, art) => {
  expect(tmdbArt(raw)).toBe(art);
});
