import { BLACK, type LinearRgb, luminance } from './color';

const SATURATION = 1.4;
const BLACK_FLOOR = 0.002;

/**
 * A zone's colour as a light shows it: saturation pushed the way a bulb renders
 * it, near-black put out rather than left as a muddy glow, and nothing brighter
 * than full white, so a hue keeps its balance when pushed past it.
 */
export function gradeColor(color: LinearRgb): LinearRgb {
  const level = luminance(color);
  if (level < BLACK_FLOOR) {
    return BLACK;
  }
  const push = (channel: number) => Math.max(0, level + (channel - level) * SATURATION);
  const [r, g, b] = color;
  const pushed: LinearRgb = [push(r), push(g), push(b)];
  const peak = Math.max(1, ...pushed);
  return [pushed[0] / peak, pushed[1] / peak, pushed[2] / peak];
}
