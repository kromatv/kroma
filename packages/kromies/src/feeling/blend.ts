import type { Feeling } from './feeling';

type Pair = readonly [number, number];

function toward(from: number, to: number, share: number): number {
  return from + (to - from) * share;
}

function pairToward(from: Pair, to: Pair, share: number): Pair {
  return [toward(from[0], to[0], share), toward(from[1], to[1], share)];
}

/** The face `share` of the way from one feeling to another. */
export function blend(from: Feeling, to: Feeling, share: number): Feeling {
  return {
    open: pairToward(from.open, to.open, share),
    look: pairToward(from.look, to.look, share),
    lid: toward(from.lid, to.lid, share),
    size: toward(from.size, to.size, share),
    heart: toward(from.heart, to.heart, share),
    star: toward(from.star, to.star, share),
    squeeze: toward(from.squeeze, to.squeeze, share),
    spiral: toward(from.spiral, to.spiral, share),
    sparkle: toward(from.sparkle, to.sparkle, share),
    hood: toward(from.hood, to.hood, share),
    hoodLean: toward(from.hoodLean, to.hoodLean, share),
    brow: toward(from.brow, to.brow, share),
    browLean: toward(from.browLean, to.browLean, share),
    browLift: toward(from.browLift, to.browLift, share),
    mouthWidth: toward(from.mouthWidth, to.mouthWidth, share),
    smile: toward(from.smile, to.smile, share),
    gape: toward(from.gape, to.gape, share),
    mouthLift: toward(from.mouthLift, to.mouthLift, share),
    smirk: toward(from.smirk, to.smirk, share),
    wobble: toward(from.wobble, to.wobble, share),
    cat: toward(from.cat, to.cat, share),
    tongue: toward(from.tongue, to.tongue, share),
    tear: toward(from.tear, to.tear, share),
    cry: toward(from.cry, to.cry, share),
    sweat: toward(from.sweat, to.sweat, share),
    blush: toward(from.blush, to.blush, share),
  };
}

/** The same face with its eyes `open` of the way, so a blink never opens a closed eye. */
export function blinking(feeling: Feeling, open: number): Feeling {
  return { ...feeling, open: [feeling.open[0] * open, feeling.open[1] * open] };
}
