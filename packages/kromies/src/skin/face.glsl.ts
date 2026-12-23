import { MIDDLE } from '../anatomy/anatomy';

/** The cloth the face is made of. */
export const CUSHION = /* glsl */ `
const vec2 MIDDLE = vec2(${MIDDLE[0].toFixed(3)}, ${MIDDLE[1].toFixed(3)});

uniform vec3 uCream;
uniform vec3 uBlush;
uniform sampler2D uStrands;

vec3 cushion(vec2 at, float light) {
  vec2 cheek = (vec2(abs(at.x), at.y) - vec2(0.120, -0.070)) / vec2(0.031, 0.022);
  vec3 color = mix(uCream, uBlush, 0.72 * exp(-pow(dot(cheek, cheek), 1.1)));
  color *= 0.95 + 0.07 * texture2D(uStrands, at * 14.0).r;
  return color * mix(vec3(0.52, 0.30, 0.25), vec3(1.0), smoothstep(0.15, 0.95, light));
}
`;

/** Draws the features on the face, each one a distance to a shape, so they stay sharp however
 *  close the camera comes. */
export const FEATURES = /* glsl */ `
const float EYE_X = 0.084;
const float EYE_Y = -0.020;
const float EYE = 0.0335;
const float EYE_TALL = 1.14;
const float MOUTH_Y = -0.0471;

uniform vec2 uOpen;
uniform float uLid;
uniform float uSize;
uniform vec2 uLook;
uniform float uHeart;
uniform float uStar;
uniform vec3 uBrow;
uniform vec4 uMouth;
uniform float uTongue;
uniform float uTear;
uniform vec3 uIris;

float pixel;
float gloss;
vec2 relief;

float inked(float distance) {
  return 1.0 - smoothstep(-pixel, pixel, distance);
}

/** What stands on the cushion presses into it. */
vec3 pressed(vec3 under, float distance) {
  return under * (1.0 - vec3(0.20, 0.30, 0.32) * exp(-max(distance, 0.0) / 0.006));
}

/** Rounds a feature like a bead: its light moves when the head turns. */
void bead(vec2 unit, float shape, float round) {
  relief = mix(relief, unit * round, shape);
}

float oval(vec2 at, vec2 radius) {
  return (length(at / radius) - 1.0) * min(radius.x, radius.y);
}

float heartShape(vec2 at) {
  at = vec2(abs(at.x), at.y + 0.55);
  if (at.y + at.x > 1.0) {
    return length(at - vec2(0.25, 0.75)) - 0.35355;
  }
  float low = 0.5 * max(at.x + at.y, 0.0);
  vec2 tip = at - vec2(0.0, 1.0);
  return sqrt(min(dot(tip, tip), dot(at - low, at - low))) * sign(at.x - at.y);
}

float starShape(vec2 at) {
  float turn = abs(fract(atan(at.x, at.y) / 6.28319 * 5.0 + 0.5) - 0.5) * 2.0;
  return length(at) - (1.0 - 0.46 * pow(turn, 0.85));
}

float stroke(vec2 at, vec3 line, float thick) {
  float along = clamp(at.x / line.x, -1.0, 1.0);
  vec2 on = vec2(along * line.x, line.y * along + line.z * (1.0 - along * along));
  return length(at - on) - thick * (1.0 - 0.35 * along * along);
}

vec3 pupil(vec3 under, vec2 at, vec2 radius) {
  vec2 unit = at / radius;
  float down = smoothstep(0.0, 1.0, (0.10 - unit.y) * 1.05);
  vec3 deep = mix(vec3(0.009, 0.006, 0.014), uIris, 0.85 * down * exp(-unit.x * unit.x * 2.34));
  float away = oval(at, radius);
  float shape = inked(away);
  vec3 color = mix(pressed(under, away), deep, shape);
  bead(unit, shape, 0.85);
  float light = inked(oval(at - vec2(-0.30, 0.40) * radius, 0.34 * radius));
  light = max(light, inked(oval(at - vec2(0.36, -0.34) * radius, vec2(0.16 * radius.x))));
  light = max(light, inked(oval(at - vec2(0.10, 0.62) * radius, vec2(0.09 * radius.x))));
  gloss = max(gloss, shape);
  return mix(color, vec3(1.0), light * shape);
}

vec3 shining(vec3 under, vec3 paint, float shape) {
  gloss = max(gloss, shape);
  return mix(under, paint, shape);
}

vec3 eye(vec3 under, vec2 at, float open) {
  float radius = EYE * (1.0 + (uSize - 1.0) * 0.62);
  float round = open * (1.0 - uHeart) * (1.0 - uStar);
  vec3 color = under;
  if (round > 0.12) {
    color = pupil(color, at + vec2(0.0, 0.25 * radius * (1.0 - open)), vec2(radius, radius * EYE_TALL * round));
  }
  if (open <= 0.3) {
    float lid = stroke(at + vec2(0.0, 0.005 * uLid), vec3(radius * 1.05, 0.0, 0.013 * uLid), 0.0054);
    color = shining(color, vec3(0.010, 0.007, 0.012), inked(lid) * smoothstep(0.3, 0.12, open));
  }
  if (uHeart > 0.05 && open > 0.3) {
    float size = radius * 1.95 * uHeart;
    float shape = heartShape(at / size) * size;
    color = shining(pressed(color, shape), vec3(1.0, 0.075, 0.112), inked(shape));
    bead(at / size, inked(shape), 0.9);
    color = mix(color, vec3(1.0), inked(length(at - vec2(-0.44, 0.42) * radius) - 0.2 * radius) * uHeart);
  }
  if (uStar > 0.05 && open > 0.3) {
    float size = radius * 1.34 * uStar;
    float shape = starShape(at / size) * size * 0.8;
    color = shining(pressed(color, shape), vec3(1.0, 0.546, 0.033), inked(shape));
    bead(at / size, inked(shape), 0.8);
    color = mix(color, vec3(1.0), inked(length(at - vec2(-0.30, 0.34) * radius) - 0.17 * radius) * uStar);
  }
  return color;
}

vec3 brows(vec3 under, vec2 at, float side) {
  float up = EYE * (1.0 + (uSize - 1.0) * 0.62) * EYE_TALL + 0.014 + uBrow.z;
  float line = stroke(at - vec2(0.0, up), vec3(0.0125, -side * 0.0125 * uBrow.y, 0.003), 0.003 * uBrow.x);
  return mix(under, vec3(0.010, 0.007, 0.012), inked(line) * smoothstep(0.1, 0.5, uBrow.x));
}

vec3 mouth(vec3 under, vec2 at) {
  float along = at.x / uMouth.x;
  float inside = max(0.0, 1.0 - along * along);
  float top = MOUTH_Y + uMouth.w + uMouth.y * min(along * along, 1.0);
  float thick = 0.0058 * (1.0 - 0.45 * min(along * along, 1.0)) + uMouth.z * sqrt(inside);
  float beside = max(0.0, abs(at.x) - uMouth.x);
  float distance = length(vec2(beside, max(0.0, abs(at.y - top + 0.5 * thick) - 0.5 * thick + 0.0012))) - 0.0012;
  float shape = inked(distance);
  vec3 color = mix(under, mix(vec3(0.010, 0.007, 0.012), vec3(0.16, 0.016, 0.030) * mix(0.35, 1.25, smoothstep(0.0, 0.9 * thick, top - at.y)), smoothstep(0.0, 0.012, uMouth.z)), shape);
  vec2 back = at - vec2(0.0, MOUTH_Y + uMouth.w - uMouth.z * 0.8 - 0.002);
  float tongue = inked(oval(back, vec2(uMouth.x * 0.62, uMouth.z * 0.34 + 0.0001))) * shape * smoothstep(0.012, 0.02, uMouth.z);
  vec2 out_ = back + vec2(0.0, 0.2 * uMouth.z);
  tongue = max(tongue, inked(oval(out_, vec2(uMouth.x * 0.5, uMouth.x * 0.525) * max(uTongue, 0.01))) * step(0.05, uTongue));
  return mix(color, vec3(1.0, 0.205, 0.238), tongue);
}

vec3 features(vec3 under, vec2 at) {
  pixel = 0.75 * length(fwidth(at));
  gloss = 0.0;
  relief = vec2(0.0);
  float side = at.x > 0.0 ? 1.0 : -1.0;
  vec2 from = at - vec2(side * EYE_X, EYE_Y) - uLook;
  vec3 color = mouth(under, at);
  color = eye(color, from, side > 0.0 ? uOpen.x : uOpen.y);
  color = brows(color, from, side);
  float below = EYE * EYE_TALL * uSize + 0.012;
  float tear = oval(at - vec2(EYE_X + 0.012, EYE_Y - below), vec2(0.0076, 0.0103) * max(uTear, 0.01));
  return shining(color, vec3(0.202, 0.552, 1.0), inked(tear) * step(0.05, uTear));
}
`;
