import { WHEEL_COLORS } from '@kromatv/ui/tokens/colors';
import { Color } from 'three';
import { MIDDLE } from '../anatomy/anatomy';
import { KROMIES, type KromieName } from '../anatomy/who';
import { FurMaterial } from './fur.material';

/** Which colour a point of the resting fur has: a sixth of the ring, or a limb. */
const DYE = /* glsl */ `
const vec2 MIDDLE = vec2(${MIDDLE[0].toFixed(3)}, ${MIDDLE[1].toFixed(3)});

uniform vec3 uRing[6];
uniform vec3 uLimb;
uniform vec3 uSole;

vec3 dye(vec3 rest, float onRing) {
  vec2 from = rest.xy - MIDDLE;
  float at = mod(90.0 - degrees(atan(from.y, from.x)), 360.0) / 60.0;
  float seam = abs(at - floor(at + 0.5));
  vec3 ring = uRing[int(min(floor(at), 5.0))] * mix(0.55, 1.0, smoothstep(0.0, 0.05, seam));
  vec3 limb = mix(uLimb, uSole, 0.4 * smoothstep(0.0, 1.0, (0.36 - rest.y) / 0.4));
  return mix(limb, ring, step(0.5, onRing));
}
`;

/** The ring's colours are for a flat mark. Cloth in a soft light needs them stronger. */
function dyed(color: string): Color {
  return new Color(color).offsetHSL(0, 0.12, -0.02);
}

function soleOf(segment: number): number {
  return [1, 0, 3, 4, 3, 0][segment] ?? segment;
}

/** The fur of a Kromie: the ring in its six colours, and the limbs in one of them. */
export class PlushMaterial extends FurMaterial {
  constructor(who: KromieName) {
    const { segment } = KROMIES[who];
    const ring = WHEEL_COLORS.map(dyed);
    super({
      name: 'plush',
      length: 0.017,
      dye: DYE,
      uniforms: {
        uRing: { value: ring },
        uLimb: { value: ring[segment] },
        uSole: { value: ring[soleOf(segment)] },
      },
    });
  }
}
