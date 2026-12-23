import { seated, tapping } from './seated';
import { blink, sway } from './time';

const BEAT = 0.6;

/** 1 on the beat, then down again. */
function beat(time: number, seconds: number): number {
  return Math.abs(sway(time, 2 * seconds)) ** 1.5;
}

/** In a seat, with music: its head goes from side to side, and a hand and a foot beat time. */
export const groove = seated(8 * BEAT, (time) => {
  const on = beat(time, BEAT);
  const side = 0.5 + 0.5 * sway(time, 4 * BEAT);
  return {
    aims: tapping(0.035 * on * side, 0.035 * on * (1 - side)),
    tilt: 5 * sway(time, 4 * BEAT),
    nod: 3 * on,
    stretch: 1 + 0.018 * on,
    eyes: blink(time, 8 * BEAT),
    kicks: [0.9 * on, -0.6 * on],
  };
});
