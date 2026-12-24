import { hands } from '../hands';
import type { Move, Step } from '../pose';
import made from './borrowed.json';

/** A dance as waves: the mean of each number, then the sine and the cosine of each wave. */
type Dance = (typeof made)[keyof typeof made];

function valueAt(waves: readonly number[], phase: number): number {
  const [mean = 0, ...rest] = waves;
  return rest.reduce((sum, share, index) => {
    const angle = phase * (Math.floor(index / 2) + 1);
    return sum + share * (index % 2 === 0 ? Math.sin(angle) : Math.cos(angle));
  }, mean);
}

function stepOf(lift: number): Step {
  return { lift, toes: 300 * lift };
}

/** Only the higher foot leaves the ground. */
function stepsOf(left: number, right: number) {
  return {
    footL: stepOf(Math.max(0, left - Math.max(0, right))),
    footR: stepOf(Math.max(0, right - Math.max(0, left))),
  };
}

function danced({ seconds, waves }: Dance): Move {
  return {
    seconds,
    pose: (time) => {
      const at = (key: keyof Dance['waves']) => valueAt(waves[key], (2 * Math.PI * time) / seconds);
      return hands([at('lx'), at('ly'), at('lz')], [at('rx'), at('ry'), at('rz')], {
        nod: at('nod'),
        turn: at('turn'),
        tilt: at('tilt'),
        shift: at('shift'),
        rise: at('rise'),
        stretch: 1 + at('rise'),
        feet: stepsOf(at('liftL'), at('liftR')),
      });
    },
  };
}

/** Dances of humans, from the CC0 clips of Mesh2Motion. See `third-party.json`. */
export const BORROWED = {
  charleston: danced(made.charleston),
  jacks: danced(made.jacks),
  pump: danced(made.pump),
  rally: danced(made.rally),
  roll: danced(made.roll),
  strut: danced(made.strut),
} as const satisfies Record<string, Move>;
