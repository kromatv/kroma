import { describe, expect, it } from 'vitest';
import { LENGTH, OPENS, RESTS, type Scene, sceneAt } from './score';

/** When the sound plays the note of each letter, in seconds. */
const HEARD = { k: 2.77, r: 3.17, m: 3.57, a: 3.97 };

const numberAt = (name: keyof Scene['numbers'], place: number) => (t: number) =>
  sceneAt(t).numbers[name][place] ?? Number.NaN;

const sinceFirst = numberAt('ink', 0);
const wheelTurn = numberAt('wheel', 3);
const wheelSeen = numberAt('lit', 0);

describe('the brand film', () => {
  it('begins in the dark and lets the beams come in', () => {
    const run = numberAt('streak', 0);

    expect(sceneAt(0).behind).toBe(0);
    expect(run(1)).toBeGreaterThan(run(0));
  });

  it.each([
    ['k', 0],
    ['r', 0.4],
    ['m', 0.8],
    ['a', 1.2],
  ] as const)('lands the light of the %s on its note', (letter, after) => {
    const early = sinceFirst(HEARD[letter]) - after;

    expect(early).toBeGreaterThan(0);
    expect(early).toBeLessThan(0.1);
  });

  it('has the wheel closed before the first letter, and never lets it go again', () => {
    const seen = [2.2, 2.77, 4, RESTS, OPENS].map(wheelSeen);

    expect(wheelSeen(1.8)).toBe(0);
    expect(seen).toEqual([1, 1, 1, 1, 1]);
  });

  it('turns the wheel ever slower, until it stands', () => {
    const turns = [2, 2.5, 3, 3.5, 4, 4.5].map(wheelTurn);
    const steps = turns.slice(1).map((turn, i) => (turns[i] ?? 0) - turn);

    expect(steps).toEqual([...steps].sort((a, b) => b - a));
    expect(wheelTurn(RESTS)).toBe(0);
  });

  it('keeps the wheel shut while it rests, and opens it past the edges of the screen', () => {
    expect([RESTS, OPENS].map((t) => sceneAt(t).opens)).toEqual([0, 0]);
    expect(sceneAt(LENGTH).opens).toBe(1);
  });

  it('breathes in light while it waits', () => {
    const glow = numberAt('glow', 2);

    expect(glow(OPENS)).toBeGreaterThan(glow(RESTS));
  });
});
