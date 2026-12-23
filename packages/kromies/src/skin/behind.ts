import { Color, type IUniform } from 'three';
import { KROMIES, type KromieName } from '../anatomy/who';
import { WHEEL_COLORS } from '@kromatv/ui/tokens/colors';

/** `behind(facing, toEye)` is what the two lamps behind a Kromie leave on the edge of a thing. */
export const BEHIND = /* glsl */ `
uniform vec3 uFromLeft;
uniform vec3 uFromRight;

vec3 behind(vec3 facing, vec3 toEye) {
  float edge = pow(1.0 - clamp(dot(facing, toEye), 0.0, 1.0), 1.5);
  vec3 lamp = mix(uFromLeft, uFromRight, smoothstep(-0.55, 0.55, facing.x));
  return lamp * edge * smoothstep(-0.65, 0.55, facing.y);
}
`;

const COOL = '#c79bff';
const WARM = '#ffc08a';

export type Lamps = Record<'uFromLeft' | 'uFromRight', IUniform<Color>>;

function lampsOf(cool: Color, warm: Color): Lamps {
  return { uFromLeft: { value: cool }, uFromRight: { value: warm } };
}

/** The colour of the arms and the feet of a Kromie, which is also that of its lamps. */
export function ownColor(who: KromieName): Color {
  return new Color(WHEEL_COLORS[KROMIES[who].segment]);
}

/** The lamps behind one Kromie, this strong: one cooler than its own colour, one warmer. */
export function lampsBehind(who: KromieName, strong: number): Lamps {
  const own = ownColor(who);
  return lampsOf(
    own.clone().lerp(new Color(COOL), 0.5).multiplyScalar(strong),
    own.clone().lerp(new Color(WARM), 0.55).multiplyScalar(strong),
  );
}

/** The lamps on what any of them may wear. */
export function lampsOnThings(strong: number): Lamps {
  return lampsOf(new Color(COOL).multiplyScalar(strong), new Color(WARM).multiplyScalar(strong));
}
