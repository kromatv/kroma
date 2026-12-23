import { describe, expect, it } from 'vitest';
import { Looking } from './look';

const AN_AGE = 100;

describe('Looking', () => {
  it('turns with the finger, no further than it is allowed', () => {
    const looking = new Looking();
    looking.drag(0.2);
    expect(looking.step(1).yaw).toBeCloseTo(-15, 2);

    looking.drag(9);

    expect(looking.step(1).yaw).toBeCloseTo(-30, 2);
  });

  it('comes back once it is left alone', () => {
    const looking = new Looking();
    looking.drag(0.2);
    looking.step(1);

    looking.step(AN_AGE);

    expect(looking.step(AN_AGE).yaw).toBeCloseTo(0);
  });

  it('leans after the pointer and the scroll, and never past the edges', () => {
    const looking = new Looking();
    looking.point(4, -4);
    looking.scroll(1);

    const { yaw, pitch } = looking.step(AN_AGE);

    expect(yaw).toBeCloseTo(-2);
    expect(pitch).toBeCloseTo(-1.6);
  });
});
