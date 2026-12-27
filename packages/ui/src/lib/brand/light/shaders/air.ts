export const DOWN_VS = `
attribute vec2 aCorner;
uniform vec2 uView;
varying vec2 vUv;
varying vec4 vOne;
varying vec4 vTwo;
void main() {
  vec2 step_ = 0.5 / uView;
  vUv = aCorner * 0.5 + 0.5;
  vOne = vec4(vUv - step_, vUv + step_);
  vTwo = vec4(vUv + vec2(step_.x, -step_.y), vUv + vec2(-step_.x, step_.y));
  gl_Position = vec4(aCorner, 0.0, 1.0);
}`;

/** The first shrink finds how strong a light was before it burned out to white: what is brighter glows further. */
export const FIRST_FS = `
precision mediump float;
varying vec2 vUv;
varying vec4 vOne;
varying vec4 vTwo;
uniform sampler2D uFrom;
vec3 strong(vec2 at) {
  return -log(1.0 - 0.996 * texture2D(uFrom, at).rgb);
}
void main() {
  vec3 around = strong(vOne.xy) + strong(vOne.zw) + strong(vTwo.xy) + strong(vTwo.zw);
  gl_FragColor = vec4(sqrt(sqrt((strong(vUv) * 0.5 + around * 0.125) / 5.6)), 1.0);
}`;

const TRUE_LIGHT = `
vec3 light(sampler2D from, vec2 at) {
  vec3 root = texture2D(from, at).rgb;
  root *= root;
  return root * root;
}`;

export const DOWN_FS = `
precision mediump float;
varying vec2 vUv;
varying vec4 vOne;
varying vec4 vTwo;
uniform sampler2D uFrom;
${TRUE_LIGHT}
void main() {
  vec3 around = light(uFrom, vOne.xy) + light(uFrom, vOne.zw) + light(uFrom, vTwo.xy) + light(uFrom, vTwo.zw);
  gl_FragColor = vec4(sqrt(sqrt(light(uFrom, vUv) * 0.5 + around * 0.125)), 1.0);
}`;

export const UP_VS = `
attribute vec2 aCorner;
uniform vec2 uView;
varying vec2 vUv;
varying vec4 vOne;
varying vec4 vTwo;
varying vec4 vThree;
varying vec4 vFour;
void main() {
  vec2 step_ = 2.0 / uView;
  vUv = aCorner * 0.5 + 0.5;
  vOne = vec4(vUv - step_, vUv + step_);
  vTwo = vec4(vUv + vec2(step_.x, -step_.y), vUv + vec2(-step_.x, step_.y));
  vThree = vec4(vUv - vec2(2.0 * step_.x, 0.0), vUv + vec2(2.0 * step_.x, 0.0));
  vFour = vec4(vUv - vec2(0.0, 2.0 * step_.y), vUv + vec2(0.0, 2.0 * step_.y));
  gl_Position = vec4(aCorner, 0.0, 1.0);
}`;

export const UP_FS = `
precision mediump float;
varying vec2 vUv;
varying vec4 vOne;
varying vec4 vTwo;
varying vec4 vThree;
varying vec4 vFour;
uniform sampler2D uFrom;
uniform sampler2D uOver;
${TRUE_LIGHT}
void main() {
  vec3 near = light(uFrom, vOne.xy) + light(uFrom, vOne.zw) + light(uFrom, vTwo.xy) + light(uFrom, vTwo.zw);
  vec3 far = light(uFrom, vThree.xy) + light(uFrom, vThree.zw) + light(uFrom, vFour.xy) + light(uFrom, vFour.zw);
  gl_FragColor = vec4(sqrt(sqrt(near * 0.145 + far * 0.08 + light(uOver, vUv) * 0.22)), 1.0);
}`;

export const RAY_VS = `
precision highp float;
attribute vec2 aCorner;
uniform vec2 uShift;
uniform mediump vec2 uDrag;
varying vec2 vUv;
varying vec2 vStep;
void main() {
  vUv = aCorner * 0.5 + 0.5;
  vStep = (0.5 + 0.5 * uShift - vUv) * uDrag.x;
  gl_Position = vec4(aCorner, 0.0, 1.0);
}`;

/** Drags a picture out of its middle, as light does that shines through the dust in a room. */
export const RAY_FS = `
precision mediump float;
varying vec2 vUv;
varying vec2 vStep;
uniform sampler2D uFrom;
uniform mediump vec2 uDrag;
void main() {
  vec3 light = vec3(0.0);
${Array.from({ length: 8 }, (_, i) => `  light += texture2D(uFrom, vUv + vStep * ${i}.0).rgb * (1.0 - ${i}.0 * uDrag.y);`).join('\n')}
  gl_FragColor = vec4(light / (8.0 - 28.0 * uDrag.y), 1.0);
}`;

export const ROOM_VS = `
precision highp float;
attribute vec2 aCorner;
uniform mediump vec2 uBehind;
uniform vec2 uLens;
uniform vec2 uShift;
varying vec2 vUv;
varying vec2 vOn;
void main() {
  vUv = aCorner * 0.5 + 0.5;
  vOn = (aCorner - uShift) * uLens.y / (uLens * max(uBehind.x, 0.01));
  gl_Position = vec4(aCorner, 0.0, 1.0);
}`;

/**
 * All that is soft: the glow of the film, the light in the dust, and the one behind the logo, which is
 * wide, without a middle, in the colours of the wheel on each side of it. Kept as its root, for the dark.
 */
export const ROOM_FS = `
precision mediump float;
varying vec2 vUv;
varying vec2 vOn;
uniform sampler2D uGlow;
uniform sampler2D uGrain;
uniform sampler2D uRays;
uniform mediump vec4 uAir;
uniform mediump vec2 uBehind;
${TRUE_LIGHT}
vec3 behind(vec2 on) {
  vec2 flat_ = on * vec2(0.55, 1.0);
  float r = length(on), rim = max(0.0, 1.0 - r / 6.0);
  vec2 way = on / (0.6 + r);
  vec3 tone = 0.75 + 0.85 * vec3(dot(way, vec2(0.5, 0.866)), dot(way, vec2(0.5, -0.866)), -way.x);
  float thin = abs(on.y) * 9.0;
  return tone * 1.25 * rim * rim / (1.0 + 1.6 * dot(flat_, flat_))
    + rim * 1.2 / (1.0 + thin * thin) * mix(vec3(0.6, 0.8, 1.0), tone, 0.6);
}
void main() {
  vec3 glow = light(uGlow, vUv);
  glow = max(vec3(0.0), mix(vec3(dot(glow, vec3(0.333))), glow, 1.35));
  float drift = uAir.z * 0.004;
  float smoke = texture2D(uGrain, vUv * vec2(0.07, 0.05) + vec2(drift, 0.3)).r
    + 0.6 * texture2D(uGrain, vUv * vec2(0.16, 0.11) + vec2(0.7, drift)).r;
  float above = max(0.0, 1.0 - 1.15 * length(vec2((vUv.x - 0.5) * 0.8, vUv.y - 1.08)));
  vec3 rays = texture2D(uRays, vUv).rgb;
  vec3 lit = glow * uAir.x * (0.55 + 0.6 * smoke) + rays * (0.6 + rays) * uAir.w * (0.7 + 0.35 * smoke);
  lit += (vec3(0.014, 0.020, 0.030) + vec3(0.050, 0.098, 0.120) * above * above) * uAir.y;
  lit += behind(clamp(vOn, -8.0, 8.0)) * uBehind.y;
  gl_FragColor = vec4(sqrt(1.0 - exp(-lit)), 1.0);
}`;

export const AIR_VS = `
precision highp float;
attribute vec2 aCorner;
uniform vec2 uView;
uniform vec4 uAir;
varying vec2 vUv;
varying vec2 vGrain;
void main() {
  float still = floor(uAir.z * 24.0);
  vUv = aCorner * 0.5 + 0.5;
  vGrain = vUv * uView / 64.0 + fract(vec2(still * 0.618, still * 0.414));
  gl_Position = vec4(aCorner, 0.0, 1.0);
}`;

/** The one that covers the screen in every frame, so it does no more than lay the room on it. */
export const AIR_FS = `
precision mediump float;
varying vec2 vUv;
varying vec2 vGrain;
uniform sampler2D uRoom;
uniform sampler2D uGrain;
void main() {
  vec3 room = texture2D(uRoom, vUv).rgb;
  gl_FragColor = vec4(room * room + (texture2D(uGrain, vGrain).r - 0.5) * 0.022, 1.0);
}`;
