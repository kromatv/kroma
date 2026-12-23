/** Moves a layer of the plush out along the fibres, before the bones move it. */
export const GROW = {
  declare: /* glsl */ `
attribute float layer;
attribute vec4 color;
uniform float uFur;
`,
  main: /* glsl */ `
#include <begin_vertex>
vRest = position;
vLayer = layer;
vZone = color.xyz;
vStrand = uv;
vec3 combed = normal * (layer - 0.2 * layer * layer) + vec3(0.0, -0.34, 0.0) * layer * layer;
transformed += combed * uFur * color.z * mix(1.0, 0.82, color.x);
`,
};

/** Cuts the fibres out of a layer: thinner towards the tip, each with a length of its own. */
export const FIBRES = /* glsl */ `
uniform sampler2D uStrands;

float fibre(vec4 strand, float height) {
  float thick = 1.0 - pow(min(height / strand.g, 1.0), 1.5);
  float soft = max(fwidth(strand.r), 0.06);
  return smoothstep(-soft, soft, 0.86 * thick - (1.0 - strand.r)) * step(height, strand.g);
}
`;

/** Folds keep the colour of what stands in them, darker. */
export const SHADED = /* glsl */ `
vec3 shaded(vec3 color, float light) {
  return color * mix(vec3(0.36, 0.27, 0.33), vec3(1.0), smoothstep(0.1, 0.95, light));
}
`;
