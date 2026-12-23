import { describe, expect, it } from 'vitest';
import { Lamps } from './room';

const LONG = 60;

function after(...plays: boolean[]): number {
  const lamps = new Lamps();
  for (const isPlaying of plays) {
    lamps.follow({ isPlaying, seconds: LONG });
  }
  return lamps.light.current;
}

describe('Lamps', () => {
  it('are up before the film, down while it plays, and half up when it is paused', () => {
    expect(after(false)).toBeCloseTo(1, 3);
    expect(after(true)).toBeCloseTo(0.05, 3);
    expect(after(true, false)).toBeCloseTo(0.45, 3);
  });

  it('go down little by little', () => {
    const lamps = new Lamps();

    lamps.follow({ isPlaying: true, seconds: 0.5 });

    expect(lamps.light.current).toBeCloseTo(0.456, 3);
  });
});
