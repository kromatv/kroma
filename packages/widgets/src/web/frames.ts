import type { Family } from '../template/schema';

/** A family's size and corner radius, in points. */
export type Frame = { width: number; height: number; radius: number };

/** Every family as a 430-point iPhone draws it (the extra large one as a 13-inch
 * iPad does), from Apple's widget specifications. */
export const FRAMES: Record<Family, Frame> = {
  small: { width: 170, height: 170, radius: 22 },
  medium: { width: 364, height: 170, radius: 22 },
  large: { width: 364, height: 382, radius: 22 },
  extraLarge: { width: 795, height: 379, radius: 22 },
  circular: { width: 76, height: 76, radius: 38 },
  rectangular: { width: 172, height: 76, radius: 0 },
  inline: { width: 257, height: 26, radius: 0 },
};

const ACCESSORIES: ReadonlySet<Family> = new Set(['circular', 'rectangular', 'inline']);

/** The Lock Screen families, which the system draws in one vibrant ink. */
export function isAccessory(family: Family): boolean {
  return ACCESSORIES.has(family);
}
