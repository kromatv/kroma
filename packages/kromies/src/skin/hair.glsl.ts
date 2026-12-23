import { WILDEST } from './groom';

/** From the middle of a hair to its side, in pixels. A thinner one would come and go. */
const THINNEST = 0.45;

/** Grows a hair from its root, before the bones move it. */
export const GROW = {
  declare: /* glsl */ `
attribute vec3 root;
attribute vec4 zone;
attribute vec4 lean;
uniform float uFur;
uniform float uWide;
uniform float uHeight;
uniform vec3 uSway;
varying vec3 vDye;
varying vec3 vAlong;
varying float vTip;
varying float vLight;
varying float vDeep;
`,
  main: /* glsl */ `
float tip = position.y;
float grown = uFur * mix(0.60, 1.15, zone.w) * mix(0.25, 1.0, zone.z) * mix(1.0, 0.82, zone.x);
vec3 wild = ${WILDEST.toFixed(1)} * (lean.xyz - normal * dot(lean.xyz, normal));
vec3 transformed = root + grown * (normal * (tip - 0.2 * tip * tip) + wild * (0.30 * tip + 0.55 * tip * tip));
transformed += uSway * (grown / uFur) * tip * tip;
transformed.y = max(transformed.y, 0.001);
vec3 along = normal * (1.0 - 0.4 * tip) + wild * (0.30 + 1.1 * tip);
vDye = shaded(dye(root, zone.x), zone.y) * mix(0.86, 1.16, lean.w);
vTip = tip;
vLight = zone.y;
`,
  turn: /* glsl */ `
#include <project_vertex>
#ifdef USE_SKINNING
  along = (skinMatrix * vec4(along, 0.0)).xyz;
#endif
vAlong = normalize(normalMatrix * along);
float pixel = -mvPosition.z * 2.0 / (projectionMatrix[1][1] * uHeight);
vDeep = mix(mix(0.68, 1.14, smoothstep(0.0, 0.55, tip)), 1.0, 0.6 * smoothstep(1.0, 4.0, pixel / uWide));
float wide = max(uWide * (1.0 - 0.65 * tip), ${THINNEST} * pixel);
mvPosition.xyz += normalize(cross(vAlong, mvPosition.xyz)) * position.x * wide;
gl_Position = projectionMatrix * mvPosition;
`,
};

/** Folds keep the colour of what stands in them, darker. */
export const SHADED = /* glsl */ `
vec3 shaded(vec3 color, float light) {
  return color * mix(vec3(0.42, 0.33, 0.40), vec3(1.0), smoothstep(0.1, 0.95, light));
}
`;

export const VARYINGS = /* glsl */ `
varying vec3 vDye;
varying vec3 vAlong;
varying float vTip;
varying float vLight;
varying float vDeep;
`;

/** Hairs shade each other down to their roots. */
export const PAINT = /* glsl */ `
#include <color_fragment>
diffuseColor.rgb = mix(vDye, vec3(1.0), 0.07 + 0.05 * vTip) * vDeep;
`;

/** A hair takes its light from the way it leans and from the body it grows on. */
export const LEAN = /* glsl */ `
float faceDirection = 1.0;
vec3 upright = normalize(vNormal);
vec3 normal = normalize(upright + 0.22 * normalize(vAlong));
vec3 nonPerturbedNormal = normal;
`;

/** The lamps behind it shine through the ends of the hairs. */
export const RIM = /* glsl */ `
outgoingLight = totalDiffuse + (0.6 * diffuseColor.rgb + 0.4) * behind(upright, normalize(vViewPosition)) * mix(2.4, 3.8, vTip) * vLight;
#include <opaque_fragment>
`;
