import type { AmbientIntensity } from '@kromatv/core';

export interface AmbientGlowProps {
  /** The stage's measured size, in any unit: the glow places itself in fractions of it. */
  stage: { width: number; height: number };
  /** The film's display ratio, once known. Until then the picture is taken to fill the stage. */
  aspect?: number;
  /** How fast the light follows the picture. Default `off`, which draws nothing and reads nothing. */
  mode?: AmbientIntensity | 'off';
  /** Fades the glow out and stops reading frames, without forgetting its colours. */
  hidden?: boolean;
}
