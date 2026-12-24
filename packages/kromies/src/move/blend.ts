import type { Both, Direction, Stance, Step } from './pose';

function toward(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}

function bothToward(from: Both, to: Both, share: number): Both {
  return [toward(from[0], to[0], share), toward(from[1], to[1], share)];
}

function turnToward(from: Direction, to: Direction, share: number): Direction {
  return [
    toward(from[0], to[0], share),
    toward(from[1], to[1], share),
    toward(from[2], to[2], share),
  ];
}

function aimsToward(from: Stance['aims'], to: Stance['aims'], share: number): Stance['aims'] {
  return {
    armL: turnToward(from.armL, to.armL, share),
    foreL: turnToward(from.foreL, to.foreL, share),
    armR: turnToward(from.armR, to.armR, share),
    foreR: turnToward(from.foreR, to.foreR, share),
  };
}

function stepToward(from: Step, to: Step, share: number): Step {
  return {
    lift: toward(from.lift, to.lift, share),
    toes: toward(from.toes, to.toes, share),
    ahead: toward(from.ahead ?? 0, to.ahead ?? 0, share),
  };
}

/** The body `share` of the way from one stance to another. */
export function blendStances(from: Stance, to: Stance, share: number): Stance {
  return {
    aims: aimsToward(from.aims, to.aims, share),
    long: bothToward(from.long, to.long, share),
    round: bothToward(from.round, to.round, share),
    nod: toward(from.nod, to.nod, share),
    turn: toward(from.turn, to.turn, share),
    tilt: toward(from.tilt, to.tilt, share),
    shift: toward(from.shift, to.shift, share),
    rise: toward(from.rise, to.rise, share),
    stretch: toward(from.stretch, to.stretch, share),
    eyes: toward(from.eyes, to.eyes, share),
    look: bothToward(from.look, to.look, share),
    feet: {
      footL: stepToward(from.feet.footL, to.feet.footL, share),
      footR: stepToward(from.feet.footR, to.feet.footR, share),
    },
  };
}
