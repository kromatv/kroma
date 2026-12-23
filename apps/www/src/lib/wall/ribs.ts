/** Everything about the ribbed wall of the cinema that does not depend on what lights it.
 *  `ribAt` is the wall at a place, `shineOf` how much a light from `way` shines on it, and
 *  `onTheWall` the colour to draw. */
export const RIBS_GLSL = /* glsl */ `
const float RIB = 0.115;

struct Rib {
  float number;
  float across;
  float groove;
  vec3 at;
  vec3 normal;
};

Rib ribAt(vec2 at) {
  float across = 2.0 * fract(at.x / RIB + 0.5) - 1.0;
  float slope = 0.92 * across;
  float bulge = sqrt(1.0 - slope * slope);
  float groove = smoothstep(1.0, 0.86 - 2.0 * fwidth(at.x / RIB), abs(across));
  vec3 place = vec3(at, 0.5 * RIB * (bulge - 1.0));
  return Rib(floor(at.x / RIB + 0.5), across, groove, place, vec3(slope, 0.0, bulge));
}

float shineOf(Rib rib, vec3 way) {
  vec3 eye = normalize(cameraPosition - rib.at);
  float polish = 1.6 * pow(max(dot(rib.normal, normalize(way + eye)), 0.0), 34.0);
  return max(dot(rib.normal, way), 0.0) * (0.5 + polish);
}

vec4 onTheWall(Rib rib, vec3 light, float end) {
  vec3 dark = vec3(0.01, 0.011, 0.014) * rib.normal.z;
  vec3 seen = 1.0 - exp(-1.1 * (light + dark) * rib.groove);
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  return vec4(max(vec3(0.0), seen * end + (grain - 0.5) / 200.0), 1.0);
}
`;

export const WALL_VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = position.xy;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

/** The wall melts into the page where it is dark. */
export const WALL = { transparent: true, premultipliedAlpha: true, depthWrite: false } as const;
