import { IVORY, type Tone, WHEEL } from '../palette';
import { LENS, PLACE, vec3 } from './lens';

/** How much of a letter a wave of light that leaves the wheel has reached. */
export const WAVE = `
float reached(float front, float far) {
  return clamp((front - far) * 2.2, 0.0, 1.0);
}`;

/** Light pours into each letter from where it lands on it, in its own colour, and a wave out of the wheel cools them all. */
export const LETTER_VS = `
precision highp float;
attribute vec2 aAt;
attribute vec3 aOut;
attribute vec4 aTone;
attribute float aFar;
uniform mediump vec3 uInk;
${LENS}${PLACE}
varying vec4 vInk;
varying vec4 vTone;
void main() {
  vec3 at = placed(aAt);
  float dot_ = 0.75 * dotAt(at.z);
  vInk = vec4(aAt * 0.01, aOut.z, aFar);
  vTone = vec4(aTone.xyz, uInk.x - aTone.w);
  gl_Position = seen(at + vec3(aOut.xy * dot_ * (0.5 - aOut.z), 0.0));
}`;

export const LETTER_FS = `
precision mediump float;
varying vec4 vInk;
varying vec4 vTone;
uniform mediump vec3 uInk;
uniform float uHole;
${WAVE}
void main() {
  float full = clamp((vTone.w - 0.05) * 9.0 - vInk.w * 2.2, 0.0, 1.0), cold = reached(uInk.y, abs(vInk.x));
  float fresh = exp(-3.5 * max(vTone.w - 0.12, 0.0));
  float left = smoothstep(0.97 * uHole, uHole, length(vInk.xy));
  float crest = 4.0 * full * (1.0 - full) + 3.0 * cold * (1.0 - cold);
  vec3 lit = mix(mix(vec3(1.0), vTone.rgb, 0.86 - 0.3 * fresh), ${vec3(IVORY)}, cold);
  gl_FragColor = vec4(mix(lit, vec3(1.0), min(crest, 1.0) * 0.85), 1.0) * full * left * vInk.z * uInk.z * min(1.0, mix(0.8, 1.0, cold) + 0.6 * fresh);
}`;

/** What the six colours of the wheel make together. */
const MEAN = WHEEL.reduce<Tone>(
  ([red, green, blue], tone) => [
    red + tone[0] / WHEEL.length,
    green + tone[1] / WHEEL.length,
    blue + tone[2] / WHEEL.length,
  ],
  [0, 0, 0],
);

export const WHEEL_VS = `
precision highp float;
attribute vec2 aCorner;
${LENS}${PLACE}
varying vec3 vOn;
void main() {
  vOn = vec3(aCorner * 47.0 / 44.0, dotAt(uPlace.y) / (44.0 * uPlace.x));
  gl_Position = seen(placed(aCorner * 47.0));
}`;

/** Cuts the inside of the open wheel out of the film. */
export const DOOR_FS = `
precision mediump float;
varying vec3 vOn;
uniform mediump vec2 uDoor;
void main() {
  float r = length(vOn.xy);
  gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0 - uDoor.y * (1.0 - smoothstep(0.7 * uDoor.x, uDoor.x, r)));
}`;

/** The wheel, whose colours run into each other first and shine into its hub, and which opens from there to its rim. */
export const WHEEL_FS = `
precision mediump float;
varying vec3 vOn;
uniform vec4 uWheel;
uniform mediump vec3 uMuch;
float piece(float at, float middle, float soft) {
  float away = abs(mod(at - middle + 15.0, 6.0) - 3.0);
  return 1.0 - smoothstep(0.5 - soft, 0.5 + soft, away);
}
void main() {
  float r = length(vOn.xy), dot_ = vOn.z;
  float open_ = clamp((uWheel.x - 0.3409) * 1.6, 0.0, 1.0), edge = 0.5 * dot_ + 0.1 * open_;
  float cover = clamp((1.0 - r) / dot_ + 0.5, 0.0, 1.0), solid = smoothstep(uWheel.x - edge, uWheel.x + edge, r);
  float at = atan(vOn.x, vOn.y) * 0.95493 + uWheel.w;
  float soft = min(0.5, 0.4775 * dot_ / max(r, 0.05) + 0.5 * max(uWheel.z, 1.0 - solid));
  vec3 tone = ${WHEEL.map((tone, i) => `${vec3(tone)} * piece(at, ${i}.5, soft)`).join('\n    + ')};
  float q = clamp(r / uWheel.x, 0.0, 1.0), crest = 4.0 * solid * (1.0 - solid) * min(1.0, open_ * 4.0);
  vec3 spill = mix(${vec3(MEAN)}, tone, sqrt(q)) * mix(0.36 - 0.3 * open_, 0.95 - 0.65 * open_, pow(q, 2.2 + 2.0 * open_));
  vec3 inside = 1.0 - (1.0 - vec3(0.012, 0.020, 0.027)) * (1.0 - min(spill, 1.0));
  vec3 lit = mix(min(tone * (1.0 + 0.12 * uWheel.z), 1.0), vec3(1.0), uMuch.y * crest) * uMuch.x;
  gl_FragColor = vec4(mix(inside * uWheel.y * uMuch.x, lit, solid), mix(uWheel.y * (1.0 - 0.35 * open_), 1.0, solid)) * cover * uMuch.z * mix(1.0, smoothstep(0.93, 0.78, r), open_ * (1.0 - solid));
}`;
