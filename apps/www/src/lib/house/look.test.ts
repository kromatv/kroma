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

  it('waits before it comes back', () => {
    const looking = new Looking();
    looking.drag(0.2);

    const [held, going] = [looking.step(2.4), looking.step(0.5)];

    expect(held.yaw).toBeCloseTo(-15, 5);
    expect(going.yaw).toBeCloseTo(-15 + 15 * (1 - Math.exp(-0.7)) * (1 - Math.exp(-4.5)), 4);
  });

  it('follows the pointer little by little, up as well as across', () => {
    const looking = new Looking();
    looking.point(1, 1);
    const share = 1 - Math.exp(-0.9);

    const [first, second] = [looking.step(0.1), looking.step(0.1)];

    expect(first.yaw).toBeCloseTo(5 * share, 5);
    expect(first.pitch).toBeCloseTo(1.6 * share, 5);
    expect(second.pitch).toBeCloseTo(1.6 * (1 - Math.exp(-1.8)), 5);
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
