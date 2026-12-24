/** The eyes, whatever they show, and the brows over them. */
export const EYES = /* glsl */ `
const float EYE_X = 0.084;
const float EYE_Y = -0.020;
const float EYE = 0.0335;
const float EYE_TALL = 1.14;

uniform vec2 uOpen;
uniform float uLid;
uniform float uSize;
uniform vec2 uLook;
uniform float uHeart;
uniform float uStar;
uniform float uSqueeze;
uniform float uSpiral;
uniform float uSparkle;
uniform vec2 uHood;
uniform vec3 uBrow;
uniform vec3 uIris;
uniform float uSeconds;

/** How high the edge of the upper lid is on an eye of radius 1. */
float hoodAt(float across, float side) {
  return 1.3 - 1.25 * uHood.x - uHood.y * smoothstep(0.0, 0.1, uHood.x) * side * across;
}

float lightsOf(vec2 at, vec2 radius) {
  float cut = 1.3 - 1.25 * uHood.x;
  float grow = 1.0 + 0.32 * uSparkle;
  vec2 low = vec2(0.36, -0.34 - 0.06 * uSparkle);
  vec2 high = vec2(0.10 + 0.12 * uSparkle, min(0.62, cut - 0.2));
  float light = inked(oval(at - vec2(-0.30, min(0.40, cut - 0.42)) * radius, 0.34 * grow * radius));
  light = max(light, inked(oval(at - low * radius, vec2(0.16 * (1.0 + 0.75 * uSparkle) * radius.x))));
  return max(light, inked(oval(at - high * radius, vec2(0.09 * (1.0 + 0.4 * uSparkle) * radius.x))));
}

vec3 pupil(vec3 under, vec2 at, vec2 radius, float side) {
  vec2 unit = at / radius;
  float down = smoothstep(0.0, 1.0, (0.10 - unit.y) * 1.05);
  vec3 deep = mix(vec3(0.009, 0.006, 0.014), uIris, 0.85 * down * exp(-unit.x * unit.x * 2.34));
  float lid = (unit.y - hoodAt(unit.x, side)) * radius.y;
  float away = max(oval(at, radius), lid);
  float shape = inked(away);
  vec3 color = mix(pressed(under, away), deep, shape);
  bead(unit, shape, 0.85);
  gloss = max(gloss, shape);
  color = mix(color, vec3(1.0), lightsOf(at, radius) * shape);
  float edge = max(abs(lid) - 0.0042, oval(at, 1.1 * radius));
  return written(color, inked(edge) * smoothstep(0.02, 0.1, uHood.x));
}

/** Pressed together, like an arrow that points at the other one. */
float squeezed(vec2 at, float radius) {
  vec2 tip = vec2(-0.82, 0.0) * radius;
  vec2 end = vec2(0.95, 0.62) * radius;
  return straight(vec2(at.x, abs(at.y)), tip, end) - 0.0052;
}

/** A line that turns outwards twice, and goes round. */
float spiralled(vec2 at, float radius) {
  float each = 1.12 * radius / 2.35;
  float turn = (atan(at.y, at.x) + 3.0 * uSeconds) / (2.0 * PI);
  float far = length(at) / each;
  float ring = clamp(floor(far - turn + 0.5), ceil(0.1 - turn), floor(2.35 - turn));
  return abs(far - ring - turn) * each - 0.0036;
}

vec3 heartEye(vec3 under, vec2 at, float radius) {
  float size = radius * 1.95 * uHeart;
  float shape = heartShape(at / size) * size;
  vec3 color = shining(pressed(under, shape), vec3(1.0, 0.075, 0.112), inked(shape));
  bead(at / size, inked(shape), 0.9);
  return mix(color, vec3(1.0), inked(length(at - vec2(-0.44, 0.42) * radius) - 0.2 * radius) * uHeart);
}

vec3 starEye(vec3 under, vec2 at, float radius) {
  float size = radius * 1.34 * uStar;
  float shape = starShape(at / size) * size * 0.8;
  vec3 color = shining(pressed(under, shape), vec3(1.0, 0.546, 0.033), inked(shape));
  bead(at / size, inked(shape), 0.8);
  return mix(color, vec3(1.0), inked(length(at - vec2(-0.30, 0.34) * radius) - 0.17 * radius) * uStar);
}

vec3 eye(vec3 under, vec2 at, float open, float side) {
  float radius = EYE * (1.0 + (uSize - 1.0) * 0.62);
  float drawn = (1.0 - uSqueeze) * (1.0 - uSpiral);
  float round = open * (1.0 - uHeart) * (1.0 - uStar) * drawn;
  vec2 outwards = vec2(at.x * side, at.y);
  vec3 color = under;
  if (round > 0.12) {
    color = pupil(color, at + vec2(0.0, 0.25 * radius * (1.0 - open)), vec2(radius, radius * EYE_TALL * round), side);
  }
  if (open <= 0.3) {
    float lid = stroke(at + vec2(0.0, 0.005 * uLid), vec3(radius * 1.05, 0.0, 0.013 * uLid), 0.0054);
    color = written(color, inked(lid) * smoothstep(0.3, 0.12, open) * drawn);
  }
  if (uHeart > 0.05 && open > 0.3) {
    color = heartEye(color, at, radius);
  }
  if (uStar > 0.05 && open > 0.3) {
    color = starEye(color, at, radius);
  }
  color = written(color, inked(squeezed(outwards, radius * max(uSqueeze, 0.1))) * smoothstep(0.3, 0.8, uSqueeze));
  return written(color, inked(spiralled(outwards, radius * max(uSpiral, 0.1))) * smoothstep(0.3, 0.8, uSpiral));
}

vec3 brows(vec3 under, vec2 at, float side) {
  float up = EYE * (1.0 + (uSize - 1.0) * 0.62) * EYE_TALL + 0.014 + uBrow.z;
  float line = stroke(at - vec2(0.0, up), vec3(0.0135, -side * 0.0125 * uBrow.y, 0.003), 0.0036 * uBrow.x);
  return written(under, inked(line) * smoothstep(0.1, 0.5, uBrow.x));
}

/** What runs from the eyes and off the forehead. */
uniform float uTear;
uniform float uCry;
uniform float uSweat;

float stream(vec2 at, float side) {
  float tall = 0.118 * uCry;
  float down = clamp(-at.y / tall, 0.0, 1.0);
  float wide = 0.0115 + 0.004 * down + 0.0014 * sin(9.0 * down + side - 5.0 * uSeconds);
  return length(vec2(at.x, max(max(at.y, -at.y - tall), 0.0))) - wide;
}

vec3 water(vec3 under, vec2 at, float side) {
  float below = EYE * EYE_TALL * uSize + 0.012;
  float drop = oval(at - vec2(EYE_X + 0.012, EYE_Y - below), vec2(0.0076, 0.0103) * max(uTear, 0.01));
  vec3 color = shining(under, WATER, inked(drop) * step(0.05, uTear));
  if (uSweat > 0.05) {
    float size = 0.0118 * uSweat;
    vec2 unit = (at - vec2(-0.112, 0.062)) / size;
    color = shining(color, WATER, inked(dropShape(unit) * size));
    color = mix(color, vec3(1.0), 0.8 * inked(length(at - vec2(-0.112, 0.062) - vec2(-0.3, -0.2) * size) - 0.24 * size));
  }
  if (uCry > 0.05) {
    vec2 from = vec2(at.x - side * EYE_X, at.y - EYE_Y + 0.012);
    float river = stream(from, side);
    color = shining(pressed(color, river), WATER, inked(river));
    bead(vec2(from.x / 0.0155, 0.0), inked(river), 0.7);
  }
  return color;
}
`;
