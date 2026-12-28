import { inksOf } from './ground';
import type { Ground } from './icon-design';

const LIGHT = '#FFFFFF';
const DARK = '#18181B';
const PALE = 0.62;

const channel = (ink: string, at: number) => Number.parseInt(ink.slice(at, at + 2), 16) / 255;

const lightness = (ink: string) =>
  0.299 * channel(ink, 1) + 0.587 * channel(ink, 3) + 0.114 * channel(ink, 5);

/** White, or near black on a ground too pale for white. */
export function inkOn(ground: Ground): string {
  const inks = inksOf(ground).map(lightness);
  const mean = inks.reduce((sum, light) => sum + light, 0) / inks.length;
  return mean > PALE ? DARK : LIGHT;
}
