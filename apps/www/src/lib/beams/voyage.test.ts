import { describe, expect, it } from 'vitest';
import { ARRIVED, voyageAt } from './voyage.ts';

describe('voyageAt', () => {
  it('starts inside the source, stretched', () => {
    expect(voyageAt(0)).toEqual({ travel: 0, reach: 0, stretch: 2 });
  });

  it('rushes first, then slows to a drift', () => {
    const rush = voyageAt(1).travel - voyageAt(0).travel;
    const drift = voyageAt(21).travel - voyageAt(20).travel;

    expect(rush).toBeGreaterThan(8);
    expect(drift).toBeCloseTo(1, 3);
  });

  it('loses most of its rush in the first second', () => {
    expect(voyageAt(0.9).stretch).toBeCloseTo(1 + 1 / Math.E, 10);
  });

  it('reaches slowly at first', () => {
    expect(voyageAt(0.55).reach).toBeCloseTo(1, 10);
  });

  it('stops reaching further once it has crossed the page', () => {
    expect(voyageAt(1.1).reach).toBe(ARRIVED.reach);
    expect(voyageAt(60).reach).toBe(ARRIVED.reach);
  });
});
