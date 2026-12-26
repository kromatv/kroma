import { type LinearRgb, srgbByte } from './color';

const CUT_GAP = 0.1;

/**
 * Whether the picture's edges changed so much from one frame read to the next
 * that the film cut to another shot: the zones' colours moved, on average, by a
 * tenth of their range. The light then takes the new colours at once instead of
 * easing toward them.
 */
export function isCut(before: readonly LinearRgb[] | null, after: readonly LinearRgb[]): boolean {
  if (before?.length !== after.length || after.length === 0) {
    return false;
  }
  const now = after.flat().map(srgbByte);
  const moved = before
    .flat()
    .reduce((sum, was, i) => sum + Math.abs(srgbByte(was) - Number(now[i])), 0);
  return moved / (now.length * 255) >= CUT_GAP;
}
