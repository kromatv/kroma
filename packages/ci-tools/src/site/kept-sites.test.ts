import { expect, it } from 'vitest';
import { keptSite } from './kept-sites';

it('knows where a site puts its files and how long they stay', () => {
  expect(keptSite('apps/www')).toEqual({ build: 'dist/client', days: 2 });
});

it.each(['', 'apps/nope'])('names the sites it knows when asked for "%s"', (directory) => {
  expect(() => keptSite(directory)).toThrow('<apps/kit|apps/open|apps/www>');
});
