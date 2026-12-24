import { MIDDLE } from '../anatomy/anatomy';
import { EYES } from './eyes.glsl';
import { MOUTH } from './mouth.glsl';
import { SHAPES } from './shapes.glsl';

/** The cloth the face is made of. */
export const CUSHION = /* glsl */ `
const vec2 MIDDLE = vec2(${MIDDLE[0].toFixed(3)}, ${MIDDLE[1].toFixed(3)});

uniform vec3 uCream;
uniform vec3 uBlush;

vec3 cushion(vec2 at, float light) {
  vec2 cheek = (vec2(abs(at.x), at.y) - vec2(0.120, -0.070)) / vec2(0.031, 0.022);
  vec3 color = mix(uCream, uBlush, 0.72 * exp(-pow(dot(cheek, cheek), 1.1)));
  return color * mix(vec3(0.52, 0.30, 0.25), vec3(1.0), smoothstep(0.15, 0.95, light));
}
`;

/** Draws the features on the face. */
export const FEATURES = /* glsl */ `
${SHAPES}
${EYES}
${MOUTH}
uniform float uWarm;

/** Warmer and wider cheeks, on top of the ones every face has. */
vec3 blushing(vec3 under, vec2 at) {
  vec2 cheek = (vec2(abs(at.x), at.y) - vec2(0.120, -0.066)) / vec2(0.040, 0.027);
  return mix(under, vec3(1.0, 0.21, 0.23), 0.85 * uWarm * exp(-pow(dot(cheek, cheek), 1.2)));
}

vec3 features(vec3 under, vec2 at) {
  pixel = 0.75 * length(fwidth(at));
  gloss = 0.0;
  relief = vec2(0.0);
  float side = at.x > 0.0 ? 1.0 : -1.0;
  vec2 from = at - vec2(side * EYE_X, EYE_Y) - uLook;
  vec3 color = mouth(blushing(under, at), at);
  color = eye(color, from, side > 0.0 ? uOpen.x : uOpen.y, side);
  color = brows(color, from, side);
  return water(color, at, side);
}
`;
