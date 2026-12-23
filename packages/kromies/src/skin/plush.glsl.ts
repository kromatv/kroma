/** Moves a layer of the plush out along the fibres, before the bones move it. */
export const GROW = /* glsl */ `
vRest = position;
vOut = normal;
vLayer = layer;
float bare = onFace(position);
vec3 combed = normal * (layer - 0.2 * layer * layer) + vec3(0.0, -0.34, 0.0) * layer * layer;
transformed += combed * uFur * (1.0 - bare) * mix(1.0, 0.82, onRing(position));
`;

/** Cuts the fibres out of a layer. The hash gives each fibre its own length. */
export const FIBRES = /* glsl */ `
uniform float uDensity;

vec3 hash3(vec3 cell) {
  cell = fract(cell * vec3(0.1031, 0.1030, 0.0973));
  cell += dot(cell, cell.yxz + 33.33);
  return fract((cell.xxy + cell.yxx) * cell.zyx);
}

float fibre(vec3 rest, vec3 outward, float height) {
  vec3 at = rest * uDensity;
  at += 0.42 * sin(at.yzx * 0.83 + 1.7) + height * 0.5 * sin(at.zxy * 0.11);
  vec3 cell = floor(at);
  vec3 random = hash3(cell);
  vec3 from = fract(at) - 0.5 - 0.42 * (random - 0.5);
  from -= outward * dot(from, outward);
  float tall = 0.45 + 0.55 * random.x;
  float thick = 0.62 * (1.0 - pow(height / tall, 1.6));
  float soft = max(fwidth(at.x) + fwidth(at.y) + fwidth(at.z), 0.05) * 0.4;
  return smoothstep(-soft, soft, thick - length(from)) * step(height, tall);
}
`;
