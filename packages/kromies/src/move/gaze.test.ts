import { describe, expect, it } from 'vitest';
import { MOODS } from '../feeling/moods';
import { drift, lookAt } from './gaze';

describe('drift', () => {
  it('stays where it is while no time passes', () => {
    expect(drift([0.2, 0.4], [1, 1], 0)).toEqual([0.2, 0.4]);
  });

  it('gets there after a second', () => {
    const [x, y] = drift([0, 0], [1, -1], 1);

    expect(x).toBeCloseTo(1, 2);
    expect(y).toBeCloseTo(-1, 2);
  });
});

describe('lookAt', () => {
  it('turns the head and the eyes to the same side', () => {
    const { pose, feeling } = lookAt({ pose: { aims: {}, turn: 2 }, feeling: MOODS.calm }, [1, 0]);

    expect(pose.turn).toBe(9);
    expect(feeling.look[0]).toBeCloseTo(0.01, 5);
  });

  it('raises the head to look up', () => {
    const { pose, feeling } = lookAt({ pose: { aims: {} }, feeling: MOODS.calm }, [0, 1]);

    expect(pose.nod).toBe(-9);
    expect(feeling.look[1]).toBeCloseTo(0.008, 5);
  });
});
