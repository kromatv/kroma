import { BAND } from './bands';
import { FLIES, WRITES } from '../tune';
import { EASE, PLACE, TURN } from './lens';

/** How much of a turn each arm makes, from past the edge of the screen into the wheel. */
export const SPINS = 0.6;

/** How far the arms run into each other when the ring closes, so that their colours melt. */
const JOINS = (0.4 / 6 / SPINS).toFixed(4);

/** Where the middle of the wheel's colours is, between its hub and its rim, and half their width. */
const [MIDDLE, BROAD] = [29.5, 14.5];

/** The six arms of light that wind up into the wheel: what of them lies on it is as broad as its colours. */
export const RING_VS = `
precision highp float;
attribute vec2 aStrip;
attribute vec4 aWay;
attribute vec3 aTone;
uniform vec4 uRing;
${TURN}${EASE}${BAND}${PLACE}
vec3 lightAt(float k) {
  float out_ = pow(1.0 - clamp(k / 0.7, 0.0, 1.0), 1.5);
  float reach = ${MIDDLE} * exp(out_ * 3.2);
  float turn = TURN * ((1.0 - aWay.x) / 6.0 + ${SPINS.toFixed(1)} * (1.0 - k)) + uRing.y;
  return placed(reach * vec2(cos(turn), sin(turn)));
}
void main() {
  float tip = ease(uRing.w), closed = ease(uRing.w - 1.0);
  float slim = (1.0 - pow(aStrip.x, 3.0)) * mix(min(1.0, sqrt(aStrip.x * 4.0)), 1.0, tip);
  float k = mix(mix(uRing.x, 1.0, tip), uRing.x, aStrip.x) + closed * ${JOINS} * (0.5 - aStrip.x);
  float lies = max(closed, 1.0 - smoothstep(0.0, 0.45, 1.0 - k / 0.7));
  vec3 at = lightAt(k), next = lightAt(k + 0.004);
  vec2 way = next.xy - at.xy;
  vec2 aside = normalize(vec2(-way.y, way.x) + 1e-6);
  float far = length(at.xy), own = aWay.w - 0.5;
  float side = mix(0.075 * far * aWay.z * slim, ${((BROAD / 9) * 1.3).toFixed(3)} * uPlace.x * mix(slim, 1.0, closed), lies);
  vec3 to = vec3(aside * aWay.y * mix(0.17 * far * (0.35 + aStrip.x), ${((BROAD * 8) / 9).toFixed(3)} * uPlace.x * mix(slim, 1.0, closed), lies), 0.0);
  float u = band(at + to, next + to, vec3(aside * side, 0.0), aStrip.y);
  float lag = (1.0 - closed) * aWay.w * 4.0;
  vAt = vec4(u, aWay.w, lies, 0.0);
  vLit = vec4(aStrip.x * mix(1.6, 5.0, tip) + tip - closed, (1.0 - aStrip.x) * mix(6.0, 5.0, closed) - lag, uRing.z * mix((0.35 + 0.65 * aWay.z) * (0.3 + 0.7 * min(1.0, aStrip.x * 2.5)), 0.85, closed), 0.12 * (1.0 - closed));
  vTone = vec4(aTone * mix(1.0, 0.8, lies), 0.0);
}`;

export const THREAD_VS = `
precision highp float;
attribute vec3 aAt;
attribute vec3 aOut;
attribute vec4 aKind;
attribute vec4 aTone;
uniform vec3 uThread;
${EASE}${BAND}${PLACE}
void main() {
  float gone = uThread.x - aKind.z, lands = gone - ${FLIES.toFixed(2)};
  float flown = clamp(gone / ${FLIES.toFixed(2)}, 0.0, 1.0), wrote = clamp(lands / ${WRITES.toFixed(2)}, 0.0, 1.0);
  float head = aKind.x * flown * mix(flown, 1.0, 0.35) + (aKind.y * 1.06 - aKind.x) * (1.0 - pow(1.0 - wrote, 1.7));
  float tail = mix(-24.0, aKind.x - 2.0, ease((lands + 0.1) / 0.45));
  float way = clamp(aAt.z / aKind.x, 0.0, 1.0), soft = 26.0 + 110.0 * (1.0 - way) * (0.4 + 0.6 * max(aKind.w, 0.0));
  float before = (head - aAt.z) / soft, behind = (aAt.z - tail) / soft;
  float pen = smoothstep(0.55, 1.0, way);
  float swing = sin(3.1416 * way), near = 1.0 - 0.09 * swing * swing;
  float filled = ease(lands * 3.0 - 1.0);
  vec3 at = placed(aAt.xy) * vec3(1.0, 1.0, near);
  vec3 on = at + vec3(normalize(vec2(aOut.y, -aOut.x) + 1e-5) * uPlace.x, 0.0);
  float slim = sqrt(clamp(before, 0.0, 1.0)) * ease(behind + 0.1);
  float u = band(at, on, vec3(aOut.xy * uPlace.x * slim, 0.0), aOut.z);
  vAt = vec4(u, aTone.x + aAt.z * 0.0012, 0.9, 0.3);
  vLit = vec4(before * 2.0, behind * 2.0, step(0.001, gone) * uThread.y * (1.0 - 0.35 * filled) * mix(1.0, pen, aKind.w < 0.0 ? 1.0 : 0.0) * mix(0.75, 0.95, max(aKind.w, 0.0)), mix(uThread.z, 0.2, max(aKind.w, 0.0)));
  vTone = vec4(aTone.yzw, max(aKind.w, 0.0));
}`;
