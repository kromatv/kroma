import { describe, expect, it } from 'vitest';
import { GENRE_GAP, genreCellMin } from './genre-grid';

describe('genreCellMin', () => {
  it('fits two tiles across a phone between its gutters', () => {
    const room = 390 - 16 * 2;

    expect(genreCellMin(390) * 2 + GENRE_GAP).toBeLessThanOrEqual(room);
  });

  it('grows with the page', () => {
    expect(genreCellMin(1000)).toBe(220);
  });

  it('stops at the cap on a wide screen', () => {
    expect(genreCellMin(2400)).toBe(304);
  });
});
