import { type LinearRgb, srgbByte } from './color';

const CUT_GAP = 0.1;

const apart = (x: number, y: number) => Math.abs(srgbByte(x) - srgbByte(y));

function colorGap(a: LinearRgb, b: LinearRgb): number {
  return (apart(a[0], b[0]) + apart(a[1], b[1]) + apart(a[2], b[2])) / (3 * 255);
}

/**
 * Whether the picture's edges changed so much from one frame read to the next
 * that the film cut to another shot: the zones' colours moved, on average, by a
 * tenth of their range. The light then takes the new colours at once instead of
 * easing toward them.
 */
export function isCut(before: readonly LinearRgb[] | null, after: readonly LinearRgb[]): boolean {
  if (!before || before.length !== after.length || after.length === 0) {
    return false;
  }
  const moved = after.reduce((sum, color, i) => sum + colorGap(before[i] ?? color, color), 0);
  return moved / after.length >= CUT_GAP;
}
