import { describe, expect, it } from 'vitest';
import { SCRIM_HEIGHT, topBarRamp } from './top-bar-ramp';

const stops = (ramp: string) => [...ramp.matchAll(/ ([\d.]+)%/g)].map((m) => Number(m[1]));

describe("the top bar's darkening", () => {
  it('holds 72% at 55% of its own height and clears at its foot', () => {
    expect(stops(topBarRamp(SCRIM_HEIGHT))).toEqual([0, 55, 100]);
  });

  it('ends at the same pixel when a full-height ground draws it', () => {
    const [, middle, foot] = stops(topBarRamp(1080));

    expect(((middle ?? 0) * 1080) / 100).toBeCloseTo(SCRIM_HEIGHT * 0.55, 0);
    expect(((foot ?? 0) * 1080) / 100).toBeCloseTo(SCRIM_HEIGHT, 0);
  });
});
