import { describe, expect, it } from 'vitest';
import { MOODS } from '../feeling/moods';
import { drift, lookAt } from './gaze';
import { hanging, stanceOf } from './pose';

const LOOKING = { ...MOODS.calm, look: [0.002, 0.003] } as const;

describe('drift', () => {
  it('stays where it is while no time passes', () => {
    expect(drift([0.2, 0.4], [1, 1], 0)).toEqual([0.2, 0.4]);
  });

  it('is half way after a tenth of a second', () => {
    const [x, y] = drift([0.2, 0.4], [1, -1], 0.1);

    expect(x).toBeCloseTo(0.603, 3);
    expect(y).toBeCloseTo(-0.305, 3);
  });

  it('gets there after a second', () => {
    const [x, y] = drift([0, 0], [1, -1], 1);

    expect(x).toBeCloseTo(1, 2);
    expect(y).toBeCloseTo(-1, 2);
  });
});

describe('lookAt', () => {
  it('turns the head and the eyes to the same side', () => {
    const pose = stanceOf({ aims: hanging(), turn: 2 });

    const seen = lookAt({ pose, feeling: LOOKING }, [0.5, 0]);

    expect(seen.pose.turn).toBe(5.5);
    expect(seen.feeling.look[0]).toBeCloseTo(0.007, 5);
    expect(seen.feeling.look[1]).toBeCloseTo(0.003, 5);
  });

  it('raises the head and the eyes to look up', () => {
    const pose = stanceOf({ aims: hanging(), nod: 1 });

    const seen = lookAt({ pose, feeling: LOOKING }, [0, 0.5]);

    expect(seen.pose.nod).toBe(-6);
    expect(seen.feeling.look[0]).toBeCloseTo(0.002, 5);
    expect(seen.feeling.look[1]).toBeCloseTo(0.007, 5);
  });
});
