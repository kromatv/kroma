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

type Steep = readonly [key: Key, slope: number];

const slope = ([a, from]: Key, [b, to]: Key) => (to - from) / (b - a);

function steepAt(before: Key | undefined, key: Key, after: Key | undefined): Steep {
  if (!before || !after) {
    return [key, 0];
  }
  const [into, out] = [slope(before, key), slope(key, after)];
  return [key, into * out > 0 ? (2 * into * out) / (into + out) : 0];
}

function bend([[a, from], out]: Steep, [[b, to], into]: Steep, t: number): number {
  const x = (t - a) / (b - a);
  return mix(from, to, ease(x)) + x * (1 - x) * (out * (b - a) * (1 - x) - into * (b - a) * x);
}

/** The value at a time on a smooth line through the keys, which never swings past one of them. */
export function along(keys: readonly [Key, ...Key[]], t: number): number {
  let [from] = keys;
  for (const [i, to] of keys.entries()) {
    if (to[0] > t) {
      return i === 0
        ? to[1]
        : bend(steepAt(keys[i - 2], from, to), steepAt(from, to, keys[i + 1]), t);
    }
    from = to;
  }
  return from[1];
}
