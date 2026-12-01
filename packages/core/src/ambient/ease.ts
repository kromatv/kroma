import { type LinearRgb, luminance } from './color';

/** How fast the light follows the picture, in the four steps Hue Sync names. */
export type AmbientIntensity = 'subtle' | 'moderate' | 'high' | 'intense';

/** Every intensity, gentlest first. */
export const AMBIENT_INTENSITIES: readonly AmbientIntensity[] = [
  'subtle',
  'moderate',
  'high',
  'intense',
];

const FOLLOW_MS: Record<AmbientIntensity, number> = {
  subtle: 800,
  moderate: 350,
  high: 150,
  intense: 60,
};

const DIMMING = 0.5;

function mix(from: LinearRgb, to: LinearRgb, amount: number): LinearRgb {
  return [
    from[0] + (to[0] - from[0]) * amount,
    from[1] + (to[1] - from[1]) * amount,
    from[2] + (to[2] - from[2]) * amount,
  ];
}

function followMs(from: LinearRgb, to: LinearRgb, intensity: AmbientIntensity): number {
  return FOLLOW_MS[intensity] * (luminance(to) < luminance(from) ? DIMMING : 1);
}

/**
 * Each zone moved part of the way from its last colour to its new one, in linear
 * light. The share depends on the time that passed rather than on the frame count,
 * so a 24 fps film and a 60 fps one, or a screen and a bridge sampled at another
 * rate, follow the picture at the same speed. A zone that dims goes twice as
 * fast as one that brightens, so a scene that goes dark does not stay lit.
 */
export function easeColors(
  from: readonly LinearRgb[] | null,
  to: readonly LinearRgb[],
  step: Readonly<{ elapsedMs: number; intensity: AmbientIntensity }>,
): LinearRgb[] {
  if (!from || from.length !== to.length) {
    return [...to];
  }
  const elapsed = Math.max(step.elapsedMs, 0);
  return to.map((target, i) => {
    const last = from[i] ?? target;
    return mix(last, target, 1 - Math.exp(-elapsed / followMs(last, target, step.intensity)));
  });
}
