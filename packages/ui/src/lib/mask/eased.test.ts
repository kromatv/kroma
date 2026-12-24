import { describe, expect, it } from 'vitest';
import { easedStops } from './eased';

describe('easedStops', () => {
  it('is whole down to where it starts, and nothing where it ends', () => {
    const stops = easedStops(80, 140);

    expect(stops[0]).toEqual({ y: 80, left: 1 });
    expect(stops.at(-1)).toEqual({ y: 140, left: 0 });
  });

  it('leaves and lands more slowly than it crosses the middle', () => {
    const stops = easedStops(0, 60);
    const drops = stops.slice(1).map(({ left }, i) => (stops[i]?.left ?? 0) - left);

    expect(drops[0]).toBeCloseTo(0.074, 3);
    expect(drops[2]).toBeCloseTo(0.241, 3);
    expect(drops.at(-1)).toBeCloseTo(0.074, 3);
  });
});
