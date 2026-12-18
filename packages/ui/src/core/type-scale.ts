import { growth, type TypeSpec } from './tokens/typography';

/** The most the system text size multiplies a string of `spec` by, set at
 *  `size`. A string resized off its role keeps the role's largest size: set
 *  larger it grows less, set smaller it grows more, and it never shrinks. */
export function growthCap(spec: Readonly<TypeSpec>, size: number = spec.size): number {
  const grow = spec.grow ?? growth.body;
  if (size === spec.size) {
    return grow;
  }
  return Math.max(growth.none, (spec.size * grow) / size);
}

/** The multiple of its size a string is drawn at: the system's `fontScale`,
 *  held to `cap`. Under 1 when the person chose a smaller text size. */
export function textScale(fontScale: number, cap: number): number {
  return Math.min(fontScale, cap);
}

/** The height `lines` lines of `lineHeight` take at `scale`, rounded up to a
 *  whole point so the box never clips the last line. */
export function lineBox(lineHeight: number, lines: number, scale: number): number {
  return Math.ceil(lineHeight * lines * scale);
}
