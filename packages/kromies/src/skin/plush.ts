import { WHEEL_COLORS } from '@kromatv/ui/tokens/colors';
import { Color } from 'three';
import { MIDDLE } from '../anatomy/anatomy';
import { KROMIES, type KromieName } from '../anatomy/who';
import { lampsBehind } from './behind';
import { FurMaterial } from './fur.material';
import { SkinMaterial } from './skin.material';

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
  vec3 ring = uRing[int(min(floor(at), 5.0))] * mix(0.8, 1.0, smoothstep(0.0, 0.03, seam));
  vec3 limb = mix(uLimb, uSole, 0.4 * smoothstep(0.0, 1.0, (0.36 - rest.y) / 0.4));
  limb = mix(limb, vec3(1.0, 0.86, 0.74), 0.25 * (1.0 - smoothstep(0.003, 0.014, rest.y)));
  return mix(limb, ring, step(0.5, onRing));
}
`;

/** The ring's colours are for a flat mark. Cloth in a soft light needs them stronger. */
function dyed(color: string): Color {
  return new Color(color).offsetHSL(0, 0.04, 0);
}

/** The fur of a Kromie, and the skin under it: the ring in its six colours, and the limbs in one
 *  of them. */
export function plushOf(who: KromieName, lamps: number): { fur: FurMaterial; skin: SkinMaterial } {
  const { segment, sole } = KROMIES[who];
  const ring = WHEEL_COLORS.map(dyed);
  const uniforms = {
    uRing: { value: ring },
    uLimb: { value: ring[segment] },
    uSole: { value: ring[sole] },
    ...lampsBehind(who, lamps),
  };
  return {
    fur: new FurMaterial({ name: 'plush', length: 0.0135, wide: 0.00095, dye: DYE, uniforms }),
    skin: new SkinMaterial(uniforms, DYE),
  };
}
