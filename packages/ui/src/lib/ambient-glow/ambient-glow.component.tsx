import type { AmbientGlowProps } from './ambient-glow-types';

/** The light around a picture that does not fill its stage. Native surfaces draw
 *  their frames on a plane the page cannot read, so there is nothing to draw here. */
export function AmbientGlow(_props: Readonly<AmbientGlowProps>) {
  return null;
}
