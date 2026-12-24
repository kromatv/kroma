import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import { Color, MathUtils, type Vector3 } from 'three';

/** Where the lamps hang: high up, behind the stage. */
export const HANGS = { high: 2.5, back: -1.7 } as const;

/** One lamp of the stage: how far to the right it hangs, and how it leans, in radians. */
export interface Shaft {
  color: string;
  at: number;
  leans: number;
}

/** The six, in the colours of the ring. */
export const SHAFTS: readonly Shaft[] = WHEEL_COLORS.map((color, index) => {
  const across = index - (WHEEL_COLORS.length - 1) / 2;
  return { color, at: 0.42 * across, leans: 0.13 * across + 0.05 * Math.sin(index * 2.4) };
});

const LIT = new Color();
const COLORS = SHAFTS.map(({ color }) => new Color(color));

/** How far to the right the light of a lamp is at this height. */
export function acrossAt({ at, leans }: Shaft, high: number): number {
  return at + Math.tan(leans) * (HANGS.high - high);
}

/** How wide it is there, from its middle to where it is hardly seen, in metres. */
export function widthAt(high: number): number {
  return 0.1 + 0.13 * (HANGS.high - high);
}

/** Adds what the lamps throw on a thing that is there. It is less the closer to the reader it
 *  is. */
export function shoneOn({ x, y, z }: Vector3, into: Color): Color {
  const behind = 1 - MathUtils.smoothstep(z, HANGS.back / 2, -HANGS.back / 2);
  SHAFTS.forEach((shaft, index) => {
    const off = (x - acrossAt(shaft, y)) / widthAt(y);
    const color = COLORS[index];
    if (color) {
      into.add(LIT.copy(color).multiplyScalar(behind * Math.exp(-off * off)));
    }
  });
  return into;
}
