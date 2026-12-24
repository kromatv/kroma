const TURN = 2 * Math.PI;

/** From -1 to 1 and back, `times` in every `seconds`. */
export function sway(time: number, seconds: number): number {
  return Math.sin((TURN * time) / seconds);
}

export function smooth(value: number): number {
  const x = Math.min(1, Math.max(0, value));
  return x * x * (3 - 2 * x);
}

/** How open the eyes are when they blink once in every `seconds`. */
export function blink(time: number, seconds: number): number {
  const away = Math.abs((time % seconds) - seconds / 2) / 0.11;
  return smooth(away);
}

/** 0 at the ground and 1 at the top, once in every `seconds`: quick at the bottom and slow at the
 *  top, like anything that weighs something. */
export function bounce(time: number, seconds: number): number {
  const phase = (((time % seconds) + seconds) % seconds) / seconds;
  return 1 - (2 * phase - 1) ** 2;
}

/** 1 from `start` to `end`, 0 before and after, and `ramp` seconds to go from one to the other. */
export function during(time: number, [start, end]: readonly [number, number], ramp = 0.25): number {
  return smooth((time - start) / ramp) * smooth((end + ramp - time) / ramp);
}
