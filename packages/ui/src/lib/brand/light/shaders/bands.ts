import { LENS } from './lens';

export const BAND_OUT = `
varying vec2 vEdge;
varying vec4 vAt;
varying vec4 vLit;
varying vec4 vTone;`;

/** Puts a point of a band on the screen, a dot further out than it is, and tells how far its edge is. */
export const BAND = `
${LENS}${BAND_OUT}
vec2 dots(vec3 p) {
  return (p.xy * uLens / max(p.z, 0.05) + uShift) * 0.5 * uView;
}
float band(vec3 at, vec3 on, vec3 side, float across) {
  vec2 here = dots(at), way = normalize(dots(on) - here + vec2(1e-5, 0.0));
  vec2 out_ = vec2(-way.y, way.x);
  float wide = dot(dots(at + side) - here, out_);
  float broad = abs(wide);
  vec4 p = seen(at + side * across);
  p.xy += out_ * across * (wide < 0.0 ? -1.0 : 1.0) * 2.0 / uView * p.w;
  gl_Position = p;
  vEdge = vec2(across * (broad + 1.0), broad);
  return 0.5 + 0.5 * across * (broad + 1.0) / max(broad, 1.0);
}`;

export const BAND_FS = `
precision mediump float;
uniform sampler2D uSatin;
${BAND_OUT}
void main() {
  float cover = clamp(vEdge.y + 0.5 - abs(vEdge.x), 0.0, 1.0) * min(1.0, vEdge.y * 2.0);
  vec4 satin = texture2D(uSatin, vec2(clamp(vAt.x, 0.02, 0.98), vAt.y));
  float lag = satin.b * vAt.w;
  float lit = clamp(vLit.x - lag, 0.0, 1.0) * clamp(vLit.y - lag, 0.0, 1.0) * vLit.z * cover;
  float mid = vAt.x * 2.0 - 1.0, core = max(0.0, 1.0 - mid * mid);
  float heat = mix(0.95 + min(0.5, vLit.w * 4.0) * core * core, (0.12 + 1.9 * satin.r * satin.r + 1.2 * satin.g) * min(1.0, core * 2.5), vTone.a);
  vec3 light = 1.0 - exp(-(vTone.rgb * vTone.rgb * 2.1 + 0.03) * heat - vLit.w * core * core * core * (0.35 + 1.3 * vTone.rgb));
  lit *= mix(1.0, min(1.0, core * 1.5), vTone.a);
  gl_FragColor = vec4(light * lit, lit * mix(1.0, satin.a, vTone.a) * vAt.z);
}`;

/**
 * A beam comes from beside the eye, tip first, and flies on into the dark until it is as far away as
 * the wheel. Along it, a place is as much further in as it is further away: it looks as fast all the way.
 */
export const STREAK_VS = `
precision highp float;
attribute vec2 aStrip;
attribute vec4 aWay;
attribute vec3 aKind;
attribute vec3 aTone;
uniform vec3 uStreak;
const float DARK = 34.0;
const float NEAR = 4.9;
const float WHEEL = 1.0;
${BAND}
void main() {
  float tip = NEAR + aWay.z - uStreak.x, tail = NEAR + aWay.w - uStreak.x;
  float near = mix(clamp(tip, WHEEL, NEAR), clamp(tail, WHEEL, NEAR), aStrip.x), z = DARK * exp(-near);
  float turn = aWay.x + uStreak.z + uStreak.y * near;
  vec2 way = vec2(cos(turn), sin(turn));
  vec2 on = normalize(way + uStreak.y * vec2(-way.y, way.x));
  float ahead = near - max(tip, WHEEL - 0.4), behind = max(0.0, tail - near);
  float side = aKind.x * min(1.0, 0.8 * ahead) * min(1.0, 0.7 * behind);
  vec3 at = vec3(way * aWay.y * (1.0 - z / DARK), z);
  float u = band(at, at + vec3(on, 0.0), vec3(vec2(-on.y, on.x) * side, 0.0), aStrip.y);
  float ends = mix(2.0, 1.0, aKind.y);
  vAt = vec4(u, aWay.x + (near + uStreak.x) * 0.05, 0.9, 1.0);
  vLit = vec4(ahead * ends, behind * ends, aKind.z, 0.12 + 0.1 * aKind.y);
  vTone = vec4(aTone, aKind.y);
}`;
