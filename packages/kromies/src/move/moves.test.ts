import { describe, expect, it } from 'vitest';
import { MOVES, type MoveName } from './moves';
import type { Move, Pose } from './pose';

const OVER_THE_EDGE = new Set<MoveName>(['groove', 'hail', 'lounge', 'marvel', 'nap']);

function isMove(name: string): name is MoveName {
  return name in MOVES;
}

const NAMES = Object.keys(MOVES).filter(isMove);
const ON_THE_GROUND = NAMES.filter((name) => !OVER_THE_EDGE.has(name));

function numbersOf(pose: Pose): number[] {
  const { aims, feet = {}, look = [], long = [], round = [], ...body } = pose;
  const steps = Object.values(feet).flatMap(({ lift, toes }) => [lift, toes]);
  return [
    ...Object.values(body),
    ...look,
    ...long,
    ...round,
    ...steps,
    ...Object.values(aims).flat(),
  ];
}

function instantsOf({ seconds, pose }: Move): Pose[] {
  return Array.from({ length: 120 }, (_, index) => pose((index / 120) * seconds));
}

function footOffTheGround({ feet = {} }: Pose): number {
  return Math.min(feet.footL?.lift ?? 0, feet.footR?.lift ?? 0);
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

  it.each(ON_THE_GROUND)('%s keeps a foot on the ground at every instant', (name) => {
    const instants = instantsOf(MOVES[name]);

    const highest = Math.max(...instants.map(footOffTheGround));

    expect(highest).toBe(0);
  });
});

describe('dance', () => {
  it('lifts a foot only when its weight is over the other one', () => {
    const lifted = instantsOf(MOVES.dance).filter(({ feet }) => (feet?.footR?.lift ?? 0) > 0);

    const lightest = Math.min(...lifted.map(({ shift = 0 }) => shift));

    expect(lifted.length).toBeGreaterThan(20);
    expect(lightest).toBeGreaterThan(0.02);
  });
});

describe('dance on one foot', () => {
  it('stands on the left one with all its weight, and holds the other one up', () => {
    const pose = MOVES.dance.pose(0.4);

    expect(pose.shift).toBeCloseTo(0.042, 5);
    expect(pose.tilt).toBeCloseTo(-8.5, 5);
    expect(pose.feet?.footL).toEqual({ lift: 0, toes: 0 });
    expect(pose.feet?.footR).toEqual({ lift: 0.034, toes: 13 });
  });

  it('is over both feet on the way, with its knees bent', () => {
    const pose = MOVES.dance.pose(0);

    expect(pose.shift).toBe(0);
    expect(pose.rise).toBeCloseTo(-0.022, 5);
  });
});

describe('cheer', () => {
  it('goes up on its toes at the top, and bends its knees at the bottom', () => {
    const [low, high] = [MOVES.cheer.pose(0), MOVES.cheer.pose(0.3)];

    expect(low.rise).toBeLessThan(0);
    expect(high.rise).toBeGreaterThan(0);
    expect(high.feet?.footL?.toes).toBeLessThan(-20);
  });
});

describe('sit', () => {
  it('comes down onto what it sits on, with its legs in front of it and its toes up', () => {
    const { rise, feet } = MOVES.sit.pose(0);

    expect(rise).toBeLessThan(-0.05);
    expect(feet?.footL).toEqual({ lift: 0, toes: 62, ahead: 0.085 });
  });

  it('swings one foot, then the other', () => {
    const [first, then] = [MOVES.sit.pose(1).feet, MOVES.sit.pose(3).feet];

    expect(first).toHaveProperty('footL.toes', 71);
    expect(first).toHaveProperty('footR.toes', 53);
    expect(then).toHaveProperty('footL.toes', 53);
  });
});

describe('juggle', () => {
  it('looks up at what it throws, first to one side, then to the other', () => {
    const [one, other] = [MOVES.juggle.pose(0.32).look, MOVES.juggle.pose(0.82).look];

    expect(one?.[0]).toBeCloseTo(0.9, 2);
    expect(other?.[0]).toBeCloseTo(-0.9, 2);
    expect(one?.[1]).toBeGreaterThan(0.5);
  });

  it('moves one hand like the other, half a round later', () => {
    const [left, right] = [MOVES.juggle.pose(0.2).aims, MOVES.juggle.pose(0.7).aims];

    expect(right.armR[0]).toBeCloseTo(-left.armL[0], 5);
    expect(right.armR[1]).toBeCloseTo(left.armL[1], 5);
  });
});

describe('think', () => {
  it('waits, taps its toes with the heel on the ground, then waits again', () => {
    const toes = [0.175, 2.275, 3.675, 5.775].map(
      (time) => MOVES.think.pose(time).feet?.footL?.toes ?? Number.NaN,
    );

    expect(toes.map(Math.round)).toEqual([0, 20, 20, 0]);
  });
});

describe('wave', () => {
  it('raises only its right hand', () => {
    const { aims } = MOVES.wave.pose(0.2);

    expect(aims.foreR?.[1]).toBeGreaterThan(0);
    expect(aims.foreL?.[1]).toBeLessThan(0);
  });

  it('swings the hand from one side to the other', () => {
    const out = MOVES.wave.pose(0.6325).aims.foreR;
    const back = MOVES.wave.pose(0.2575).aims.foreR;

    expect(out?.[0]).toBeLessThan(back?.[0] ?? Number.NaN);
  });
});
