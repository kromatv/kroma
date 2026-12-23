import { WHEEL_COLORS } from '@kromatv/ui/tokens';
import { Color } from 'three';

/** The colours of the ring, for a shader. */
export const WHEEL = { value: WHEEL_COLORS.map((color) => new Color(color)) };

/** `wheel(turn)` is the colour of the ring at that turn, from 0 to 1, without steps. */
export const WHEEL_GLSL = /* glsl */ `
uniform vec3 uWheel[${WHEEL_COLORS.length}];

vec3 wheel(float turn) {
  float at = fract(turn) * ${WHEEL_COLORS.length}.0;
  int from = int(at);
  int to = from == ${WHEEL_COLORS.length - 1} ? 0 : from + 1;
  return mix(uWheel[from], uWheel[to], smoothstep(0.0, 1.0, fract(at)));
}
`;
