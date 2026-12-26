/** An even number from 0 to 1 that is always the same for the same seed. */
export function chance(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export const mix = (a: number, b: number, part: number) => a + (b - a) * part;

export const within = (x: number) => Math.min(1, Math.max(0, x));

/** From 0 to 1, slow at both ends. */
export const ease = (x: number) => within(x) ** 2 * (3 - 2 * within(x));

/** How far a time is from one to another, from 0 to 1. */
export const between = (t: number, from: number, to: number) => within((t - from) / (to - from));

export const eased = (t: number, from: number, to: number) => ease(between(t, from, to));

type Key = readonly [time: number, value: number];

const NONE: Key = [0, 0];

function slope(keys: readonly Key[], i: number): number {
  const [[a, from], [b, to]] = [keys[i] ?? NONE, keys[i + 1] ?? NONE];
  return (to - from) / (b - a);
}

function slopeAt(keys: readonly Key[], i: number): number {
  if (i === 0 || i === keys.length - 1) {
    return 0;
  }
  const [before, after] = [slope(keys, i - 1), slope(keys, i)];
  return before * after > 0 ? (2 * before * after) / (before + after) : 0;
}

/** The value at a time on a smooth line through the keys, which never swings past one of them. */
export function along(keys: readonly Key[], t: number): number {
  const next = keys.findIndex(([time]) => time > t);
  if (next <= 0) {
    return (keys[next === 0 ? 0 : keys.length - 1] ?? NONE)[1];
  }
  const [[a, from], [b, to]] = [keys[next - 1] ?? NONE, keys[next] ?? NONE];
  const x = (t - a) / (b - a);
  const [out, into] = [slopeAt(keys, next - 1) * (b - a), slopeAt(keys, next) * (b - a)];
  return mix(from, to, ease(x)) + x * (1 - x) * (out * (1 - x) - into * x);
}
