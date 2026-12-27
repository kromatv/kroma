import type { Tone } from '../palette';

/** A colour as a shader writes it. */
export const vec3 = (tone: Tone) => `vec3(${tone.map((n) => n.toFixed(4)).join(', ')})`;

export const TURN = 'const float TURN = 6.2831853;';

export const EASE = `
float ease(float x) {
  x = clamp(x, 0.0, 1.0);
  return x * x * (3.0 - 2.0 * x);
}`;

export const LENS = `
uniform vec2 uLens;
uniform vec2 uShift;
uniform vec2 uView;
vec4 seen(vec3 p) {
  return vec4(p.xy * uLens + uShift * p.z, p.z - 0.08, p.z);
}
float dotAt(float z) {
  return 2.0 / (uLens.y * uView.y) * max(z, 0.0);
}`;

/** Where a place in the logo's drawing is: the logo turns a bit to one side while light writes it. */
export const PLACE = `
uniform vec3 uPlace;
vec3 placed(vec2 at) {
  return vec3(at * uPlace.x, uPlace.y * (1.0 + uPlace.z * at.x));
}`;
