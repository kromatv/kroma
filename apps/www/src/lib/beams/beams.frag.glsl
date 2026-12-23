#version 300 es
precision highp float;

uniform vec2 uResolution;
uniform vec2 uSize;
uniform vec2 uLamp;
uniform vec4 uWords;
uniform float uUnit;
uniform float uTravel;
uniform float uDrift;
uniform float uReach;
uniform float uStretch;
uniform vec3 uWheel[6];

out vec4 colour;

const float TAU = 6.28318530718;
const float SRGB_KNEE = 0.0031308;

float hash(float n) {
  return fract(sin(n) * 43758.5453123);
}

float hash2(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float top = mix(hash2(i), hash2(i + vec2(1, 0)), f.x);
  float bottom = mix(hash2(i + vec2(0, 1)), hash2(i + vec2(1, 1)), f.x);
  return mix(top, bottom, f.y);
}

float haze(vec2 p) {
  float sum = 0.5 * noise(p) + 0.25 * noise(p * 2.03 + 7.0) + 0.125 * noise(p * 4.12 + 21.0);
  return 0.7 + 0.6 * sum;
}

vec3 vivid(vec3 light) {
  float grey = dot(light, vec3(0.2126, 0.7152, 0.0722));
  return max(vec3(0), mix(vec3(grey), light, 1.3));
}

struct Set {
  float count;
  float seed;
  float speed;
  float width;
  float share;
};

vec3 rod(Set set, float cell, vec2 at) {
  float n = mod(cell + set.count, set.count);
  float a = hash(n * 12.99 + set.seed);
  float b = hash(n * 78.23 + set.seed * 1.7);
  float c = hash(n * 37.72 + set.seed * 2.3);
  if (hash(n * 91.7 + set.seed * 3.1) > set.share) {
    return vec3(0);
  }
  float height = mix(0.35, 0.8, c);
  float depth = height / max(at.y, 0.001);
  float head = mix(1.55, 0.02, fract(uTravel * set.speed * mix(0.6, 1.3, c) + a));
  float along = (depth - head) / (mix(0.25, 0.7, b) * uStretch);
  if (along < 0.0 || along > 1.0) {
    return vec3(0);
  }
  float taper = smoothstep(0.0, 0.22, along) * smoothstep(1.0, 0.35, along);
  float angle = (cell + 0.5 + (b - 0.5) * 0.7) / set.count * TAU - TAU * 0.5;
  float off = at.x - angle;
  float width = set.width * mix(0.45, 1.25, b) * (0.25 + 0.75 * taper);
  float pixel = uSize.x / (uResolution.x * uUnit * max(at.y, 0.02));
  float drawn = max(width, pixel);
  float away = off / drawn;
  float core = exp(-1.6 * away * away) * width / drawn;
  float halo = 0.2 / (1.0 + 0.35 * away * away) * width / drawn;
  float strands = 0.72 + 0.5 * noise(vec2(off / set.width * 9.0 + n * 31.0, depth * 2.0));
  float fog = exp(-0.55 * depth);
  vec3 tint = vivid(uWheel[int(mod(n * 7.0 + floor(set.seed), 6.0))]);
  vec3 light = tint * (1.6 * core * strands + halo) * mix(0.55, 1.3, a);
  float near = smoothstep(1.15, 0.45, abs(off) * set.count / TAU);
  return (light + 0.34 * pow(core, 5.0)) * taper * fog * near;
}

vec3 rods(Set set, vec2 at) {
  float cell = floor((at.x / TAU + 0.5) * set.count);
  return rod(set, cell - 1.0, at) + rod(set, cell, at) + rod(set, cell + 1.0, at);
}

vec3 shafts(vec2 at) {
  vec3 sum = vec3(0);
  for (int i = 0; i < 6; i++) {
    float n = float(i);
    float angle = n / 6.0 * TAU + 0.045 * uDrift + 0.5 * sin(0.11 * uDrift + n);
    float off = mod(at.x - angle + TAU * 0.5, TAU) - TAU * 0.5;
    float away = off / (0.15 + 0.05 * sin(2.0 * n + 0.2 * uDrift));
    float beam = 0.55 * exp(-away * away) + 0.22 / (1.0 + 1.4 * away * away);
    sum += vivid(uWheel[i]) * beam;
  }
  return sum / (1.0 + 2.2 * at.y * at.y);
}

vec3 beams(vec2 at) {
  return 0.26 * shafts(at)
    + 1.5 * rods(Set(30.0, 3.1, 0.055, 0.0165, 0.72), at)
    + 1.2 * rods(Set(56.0, 17.7, 0.04, 0.0075, 0.6), at)
    + rods(Set(92.0, 29.3, 0.07, 0.0026, 0.5), at);
}

float besideWords(vec2 p) {
  vec2 edge = abs(p - uWords.xy) - uWords.zw;
  float distance = length(max(edge, 0.0)) + min(max(edge.x, edge.y), 0.0);
  return mix(0.06, 1.0, smoothstep(-20.0, 0.42 * uUnit, distance));
}

vec3 onScreen(vec3 light) {
  vec3 seen = 1.0 - exp(-1.7 * light) + vec3(0.0033, 0.0033, 0.004);
  vec3 bright = 1.055 * pow(seen, vec3(1.0 / 2.4)) - 0.055;
  return mix(seen * 12.92, bright, step(SRGB_KNEE, seen));
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y) * uSize / uResolution;
  vec2 q = (p - uLamp) / uUnit;
  vec2 at = vec2(atan(q.y, q.x), length(q));
  vec3 light = beams(at) * smoothstep(uReach, uReach * 0.4, at.y);
  light *= haze(p * 0.004 + vec2(0.02, -0.03) * uDrift) * besideWords(p);
  float grain = (hash2(gl_FragCoord.xy + fract(uDrift)) - 0.5) / 140.0;
  colour = vec4(onScreen(light) + grain, 1.0);
}
