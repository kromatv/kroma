import { channelAt } from './channel-at';
import { inksOf } from './ground';
import type { Ground } from './icon-design';

const LIGHT = '#FFFFFF';
const DARK = '#18181B';
const PALE = 0.62;

const lightness = (ink: string) =>
  0.299 * channelAt(ink, 1) + 0.587 * channelAt(ink, 3) + 0.114 * channelAt(ink, 5);

/** White, or near black on a ground too pale for white. */
export function inkOn(ground: Ground): string {
  const inks = inksOf(ground).map(lightness);
  const mean = inks.reduce((sum, light) => sum + light, 0) / inks.length;
  return mean > PALE ? DARK : LIGHT;
}
