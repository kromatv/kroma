import { describe, expect, it } from 'vitest';
import { MOVES, type MoveName } from './moves';
import { mirrored, type Pose } from './pose';
import { AT_REST, tapping } from './seated';

const SEATED: MoveName[] = ['groove', 'hail', 'lounge', 'marvel', 'nap'];

function instantsOf(name: MoveName): Pose[] {
  const { seconds, pose } = MOVES[name];
  return Array.from({ length: 120 }, (_, index) => pose((index / 120) * seconds));
}

describe('every move in a seat', () => {
  it.each(SEATED)('%s stays on the cushion, with both feet over the edge', (name) => {
    const poses = instantsOf(name);

    const steps = poses.flatMap(({ feet }) => Object.values(feet ?? {}));

    expect(new Set(poses.map(({ rise }) => rise))).toEqual(new Set([-0.055]));
    expect(steps).toHaveLength(240);
    expect(steps.every(({ lift, ahead = 0 }) => lift < -0.015 && ahead > 0.17)).toBe(true);
  });

  it.each(SEATED)('%s keeps its left hand on the arm of the seat, or just above it', (name) => {
    const lowest = AT_REST.foreL[1];

    const heights = instantsOf(name).map(({ aims }) => aims.foreL[1] - lowest);

    expect(Math.min(...heights)).toBeGreaterThan(-0.001);
    expect(Math.max(...heights)).toBeLessThan(0.35);
  });
});

describe('lounge', () => {
  it('swings its feet in turn, with both hands at rest', () => {
    const [first, then] = [MOVES.lounge.pose(0.6), MOVES.lounge.pose(1.8)];

    expect(first.feet?.footL?.toes).toBeCloseTo(42, 5);
    expect(first.feet?.footR?.toes).toBeCloseTo(10, 5);
    expect(then.feet?.footR?.toes).toBeCloseTo(42, 5);
    expect(first.aims).toBe(AT_REST);
  });
});

describe('groove', () => {
  it('leans to its right and beats time with its left hand, then the other way round', () => {
    const [one, other] = [MOVES.groove.pose(0.9), MOVES.groove.pose(2.1)];

    expect(one.aims.foreL[1]).toBeGreaterThan(one.aims.foreR[1]);
    expect(other.aims.foreR[1]).toBeGreaterThan(other.aims.foreL[1]);
    expect(one.tilt).toBeGreaterThan(3);
    expect(other.tilt).toBeLessThan(-3);
  });
});

describe('tapping', () => {
  it('lifts each hand on its own side of the seat', () => {
    const rest = tapping(0, 0);
    const lifted = tapping(0.05, 0);

    expect(rest).toEqual(AT_REST);
    expect(lifted.foreL[1]).toBeGreaterThan(rest.foreL[1] + 0.02);
    expect(lifted.armR).toEqual(rest.armR);
    expect(tapping(0, 0.05).armR).toEqual(mirrored(lifted.armL));
  });
});

describe('hail', () => {
  it('waves with its right hand up, then puts it back on the arm of the seat', () => {
    const [up, rested] = [MOVES.hail.pose(1.5), MOVES.hail.pose(5)];

    expect(up.aims.foreR[1]).toBeGreaterThan(0.7);
    expect(up.aims.foreR[0]).toBeLessThan(-0.1);
    expect(up.aims.armL).toBe(AT_REST.armL);
    expect(rested.aims.foreR).toEqual(AT_REST.foreR);
  });
});

describe('marvel', () => {
  it('turns to the window and leans to it, then sits back', () => {
    const [before, near, after] = [0, 4, 8.9].map((time) => MOVES.marvel.pose(time));

    expect(near?.turn).toBeCloseTo(30, 5);
    expect(before?.turn).toBeCloseTo(14, 5);
    expect(after?.turn).toBeCloseTo(14, 5);
  });
});

describe('nap', () => {
  it('lets its head sink, then comes up with a start', () => {
    const [, sunk, up] = [0, 10.5, 11.8].map((time) => MOVES.nap.pose(time));

    expect(sunk?.tilt).toBeCloseTo(10, 5);
    expect(up?.tilt).toBeCloseTo(6, 5);
  });

  it('sinks for ten seconds, slowly at first', () => {
    const tilts = [0, 5, 10].map((time) => MOVES.nap.pose(time).tilt);

    expect(tilts[0]).toBeCloseTo(6, 5);
    expect(tilts[1]).toBeCloseTo(8, 5);
    expect(tilts[2]).toBeCloseTo(10, 5);
  });

  it('keeps its feet still, back under the seat', () => {
    const toes = instantsOf('nap').map(({ feet }) => feet?.footL?.toes);

    expect(new Set(toes)).toEqual(new Set([18]));
  });
});
