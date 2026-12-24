/** What every feature of the face is drawn with. Each shape is a distance to its edge, so it stays
 *  sharp however close the camera comes. */
export const SHAPES = /* glsl */ `
const float PI = 3.14159265;
const vec3 INK = vec3(0.010, 0.007, 0.012);
const vec3 WATER = vec3(0.202, 0.552, 1.0);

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

vec3 shining(vec3 under, vec3 paint, float shape) {
  gloss = max(gloss, shape);
  return mix(under, paint, shape);
}

/** Ink does not shine: a light on it would hide the line. */
vec3 written(vec3 under, float shape) {
  gloss *= 1.0 - shape;
  relief *= 1.0 - shape;
  return mix(under, INK, shape);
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

/** A drop with its point up, one unit from its middle to its side. */
float dropShape(vec2 at) {
  float up = clamp(at.y / 1.9, 0.0, 1.0);
  return length(vec2(at.x / (1.0 - 0.62 * up), at.y > 0.0 ? at.y / 1.9 : at.y)) - 1.0;
}

float stroke(vec2 at, vec3 line, float thick) {
  float along = clamp(at.x / line.x, -1.0, 1.0);
  vec2 on = vec2(along * line.x, line.y * along + line.z * (1.0 - along * along));
  return length(at - on) - thick * (1.0 - 0.35 * along * along);
}

float straight(vec2 at, vec2 from, vec2 to) {
  vec2 way = to - from;
  return length(at - from - way * clamp(dot(at - from, way) / dot(way, way), 0.0, 1.0));
}
`;
