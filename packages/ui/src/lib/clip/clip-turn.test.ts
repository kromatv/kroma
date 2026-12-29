import { describe, expect, it } from 'vitest';
import { takeTurn } from './clip-turn';

describe('takeTurn', () => {
  it('gives the place to the latest, and back to the one just before it', () => {
    let told: string[] = [];
    const ask = (clip: string) =>
      takeTurn((mine) => told.push(mine ? `${clip} plays` : `${clip} waits`));
    const ends = ['a', 'b', 'c'].map(ask);
    expect(told).toEqual(['a plays', 'a waits', 'b plays', 'b waits', 'c plays']);
    told = [];

    ends[2]?.();
    ends[0]?.();

    expect(told).toEqual(['b plays']);
  });
});
