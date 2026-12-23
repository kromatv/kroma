import { FACE_RADIUS, MIDDLE, RING_RADIUS, TUBE_RADIUS } from '../anatomy/anatomy';

const number = (value: number) => value.toFixed(5);

/** Where a point of the resting body is, and what colour that makes it. */
export const BODY = /* glsl */ `
const vec3 MIDDLE = vec3(${MIDDLE.map(number).join(', ')});
const float RING = ${number(RING_RADIUS)};
const float TUBE = ${number(TUBE_RADIUS)};
const float FACE = ${number(FACE_RADIUS)};

uniform vec3 uRing[6];
uniform vec3 uLimb;
uniform vec3 uSole;
uniform vec3 uCream;
uniform vec3 uBlush;

float fromTube(vec3 rest) {
  vec3 from = rest - MIDDLE;
  return length(vec2(length(from.xy) - RING, from.z * 0.92));
}

float onFace(vec3 rest) {
  float away = length(rest.xy - MIDDLE.xy);
  float inside = 1.0 - smoothstep(FACE - 0.004, FACE - 0.001, away);
  return inside * step(0.036, rest.z) * step(TUBE * 0.84, fromTube(rest));
}

float onRing(vec3 rest) {
  float away = length(rest.xy - MIDDLE.xy);
  return max(step(fromTube(rest), TUBE + 0.004), step(away, FACE + 0.05) * step(0.05, rest.z));
}

float segmentAt(vec3 rest) {
  vec2 from = rest.xy - MIDDLE.xy;
  return mod(90.0 - degrees(atan(from.y, from.x)), 360.0) / 60.0;
}

vec3 bodyColor(vec3 rest) {
  float at = segmentAt(rest);
  float seam = abs(at - floor(at + 0.5));
  vec3 ring = uRing[int(min(floor(at), 5.0))] * mix(0.62, 1.0, smoothstep(0.0, 0.05, seam));
  vec3 limb = mix(uLimb, uSole, 0.4 * smoothstep(0.0, 1.0, (0.36 - rest.y) / 0.4));
  return mix(limb, ring, onRing(rest));
}

vec3 faceColor(vec3 rest) {
  vec2 cheek = (vec2(abs(rest.x), rest.y - MIDDLE.y) - vec2(0.122, -0.070)) / vec2(0.029, 0.020);
  return mix(uCream, uBlush, 0.85 * exp(-pow(dot(cheek, cheek), 1.25)));
}
`;
