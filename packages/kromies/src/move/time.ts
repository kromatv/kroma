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
