/** The six colours of the ring, around the ball. */
const COLORS = /* glsl */ `
uniform vec3 uColors[6];

vec3 colorOf(vec3 root) {
  float turn = fract(0.25 - atan(root.y, root.x) / 6.2832);
  float seam = abs(turn * 6.0 - floor(turn * 6.0 + 0.5));
  return uColors[int(turn * 6.0)] * mix(0.7, 1.0, smoothstep(0.0, 0.04, seam));
}
`;

/** Grows a hair from its root. The article about the Kromies prints most of it: change both. */
export const HAIR = /* glsl */ `
attribute vec3 root;
attribute vec4 wild;
attribute vec4 tuft;
uniform float uLong;
uniform float uWide;
uniform float uComb;
uniform float uTufts;
uniform float uTime;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vToEye;
varying float vTip;
${COLORS}
void main() {
  float tip = position.y;
  vec3 wind = 0.08 * sin(vec3(1.7, 1.3, 1.9) * uTime + 4.0 * root.yzx);
  vec3 bend = 0.4 * wild.xyz + uTufts * tuft.xyz + wind;
  bend.y -= uComb;
  bend -= root * dot(bend, root);

  vec3 along = root + bend * tip;
  float reach = uLong * mix(0.7, 1.0, wild.w) * tip;
  vec3 at = root + reach * normalize(along);

  vec4 seen = modelViewMatrix * vec4(at, 1.0);
  vec3 side = cross((modelViewMatrix * vec4(along, 0.0)).xyz, seen.xyz);
  seen.xyz += normalize(side) * position.x * uWide * (1.0 - 0.65 * tip);
  gl_Position = projectionMatrix * seen;

  vTip = tip;
  vColor = colorOf(root) * mix(1.0, mix(0.62, 1.12, tuft.w), min(uTufts, 1.0));
  vNormal = normalize(normalMatrix * root);
  vToEye = normalize(-seen.xyz);
}
`;

/** Lights a hair: from the front, through it, and from behind. */
export const LIGHT = /* glsl */ `
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vToEye;
varying float vTip;

const vec3 LAMP = normalize(vec3(-0.5, 0.75, 0.9));

void main() {
  float lamp = max(0.0, (dot(vNormal, LAMP) + 0.4) / 1.4);
  float edge = pow(1.0 - max(0.0, dot(vNormal, vToEye)), 2.0);
  vec3 color = vColor * mix(0.3, 1.0, vTip) * (0.25 + lamp);
  color += (0.4 + vColor) * 0.6 * edge * vTip * smoothstep(-0.5, 0.6, vNormal.y);
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;

/** What is under the hairs. */
export const SKIN = /* glsl */ `
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vToEye;
varying float vTip;
${COLORS}
void main() {
  vec4 seen = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * seen;
  vTip = 0.12;
  vColor = colorOf(normalize(position));
  vNormal = normalize(normalMatrix * normal);
  vToEye = normalize(-seen.xyz);
}
`;
