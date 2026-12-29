// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { bandHeight, keepBandHeight } from './band-height';

it('is as tall as a row until the band has been drawn', () => {
  expect(bandHeight('spotlight:0', 300)).toBe(300);
});

it('is what the band stood at in a grid of the same rows', () => {
  keepBandHeight('spotlight:0', 300, 412);

  expect([bandHeight('spotlight:0', 300), bandHeight('spotlight:0', 279)]).toEqual([412, 279]);
});

it('is as tall as a row when the browser keeps nothing it can read', () => {
  sessionStorage.setItem('kroma.band:spotlight:0:300', 'tall');

  expect(bandHeight('spotlight:0', 300)).toBe(300);
});

it('is forgotten without a word where the browser refuses to keep it', () => {
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
    throw new DOMException('full', 'QuotaExceededError');
  });

  expect(() => keepBandHeight('spotlight:0', 300, 412)).not.toThrow();
});
