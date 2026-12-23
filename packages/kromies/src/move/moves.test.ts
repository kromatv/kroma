import { describe, expect, it } from 'vitest';
import { MOVES, type MoveName } from './moves';
import type { Pose } from './pose';

const NAMES: MoveName[] = ['breathe', 'cheer', 'dance', 'think', 'wave'];

function numbersOf(pose: Pose): number[] {
  const { nod = 0, turn = 0, tilt = 0, stretch = 1, hop = 0, eyes = 1 } = pose;
  return [nod, turn, tilt, stretch, hop, eyes, ...Object.values(pose.aims).flat()];
}

describe('every move', () => {
  it.each(NAMES)('%s ends where it starts', (name) => {
    const move = MOVES[name];

    const start = numbersOf(move.pose(0));
    const end = numbersOf(move.pose(move.seconds));

    expect(end).toHaveLength(start.length);
    for (const [index, value] of end.entries()) {
      expect(value).toBeCloseTo(start[index] ?? Number.NaN, 5);
    }
  });

  it.each(NAMES)('%s never goes through the floor', (name) => {
    const move = MOVES[name];
    const instants = Array.from({ length: 60 }, (_, index) => (index / 60) * move.seconds);

    const lowest = Math.min(...instants.map((time) => move.pose(time).hop ?? 0));

    expect(lowest).toBeGreaterThanOrEqual(0);
  });
});

describe('wave', () => {
  it('raises only its right hand', () => {
    const { aims } = MOVES.wave.pose(0.2);

    expect(aims.foreR?.[1]).toBeGreaterThan(0);
    expect(aims.foreL?.[1]).toBeLessThan(0);
  });

  it('swings the hand from one side to the other', () => {
    const out = MOVES.wave.pose(0.5625).aims.foreR;
    const back = MOVES.wave.pose(0.1875).aims.foreR;

    expect(out?.[0]).toBeLessThan(back?.[0] ?? Number.NaN);
  });
});
