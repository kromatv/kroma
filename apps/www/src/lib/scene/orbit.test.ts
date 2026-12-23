import { describe, expect, it } from 'vitest';
import { onOrbit } from './orbit';

const ORBIT = { wide: 2, deep: 1, high: 0.5, tilt: 0.3, seconds: 8 };

describe('onOrbit', () => {
  it('is low in front and high at the back', () => {
    const [front, back] = [onOrbit(ORBIT, 0, 0), onOrbit(ORBIT, 0.5, 0)];

    expect(front[1]).toBeCloseTo(0.2);
    expect(front[2]).toBeCloseTo(1);
    expect(back[1]).toBeCloseTo(0.8);
    expect(back[2]).toBeCloseTo(-1);
  });

  it('is where the next one was a moment ago', () => {
    const later = onOrbit(ORBIT, 0, 2);

    expect(later).toEqual(onOrbit(ORBIT, 0.25, 0));
    expect(later[0]).toBeCloseTo(2);
  });
});
