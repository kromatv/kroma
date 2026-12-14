import { describe, expect, it } from 'vitest';
import { gridMetrics, POSTER_GAP } from './poster-columns';

const columns = (width: number) => gridMetrics(width).cols;

describe('gridMetrics', () => {
  it('keeps three posters on a row of a phone', () => {
    expect(columns(393)).toBe(3);
    expect(columns(466)).toBe(3);
  });

  it('sets a fourth on a phone held wide', () => {
    expect(columns(560)).toBe(4);
  });

  it('gives the inner screen of a foldable an even count, the hinge between two', () => {
    expect(columns(951 - 81)).toBe(6);
  });

  it('keeps an iPad upright beside its rail at four', () => {
    expect(columns(820 - 81)).toBe(4);
  });

  it('fills a laptop beside the whole sidebar with eight', () => {
    expect(columns(1440 - 257)).toBe(8);
  });

  it('never drops a regular width below two', () => {
    expect(columns(600)).toBeGreaterThanOrEqual(2);
    expect(columns(600) % 2).toBe(0);
  });

  it('shares the row between the posters and the gaps', () => {
    const { cols, cardW } = gridMetrics(870, 40);

    expect(cols * cardW + (cols - 1) * POSTER_GAP).toBeLessThanOrEqual(830);
    expect(cols * (cardW + 1) + (cols - 1) * POSTER_GAP).toBeGreaterThan(830);
  });
});
