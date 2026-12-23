/** The sun and its colours. `heaven` takes a place in slopes from the horizon: across, and up. */
export const HEAVEN_GLSL = /* glsl */ `
const vec2 SUN = vec2(0.037, 0.017);

float toTheSun(vec2 to) {
  return length((to - SUN) * vec2(1.0, 1.5));
}

vec3 heaven(vec2 to) {
  float warm = exp(-pow(abs(to.x - SUN.x) / 0.15, 1.6));
  float high = max(to.y, 0.0);
  vec3 low = mix(vec3(0.66, 0.22, 0.26), vec3(1.0, 0.43, 0.12), warm);
  vec3 middle = mix(vec3(0.36, 0.13, 0.36), vec3(0.78, 0.22, 0.24), warm);
  vec3 color = mix(low, middle, smoothstep(0.002, 0.036, high));
  color = mix(color, vec3(0.17, 0.09, 0.34), smoothstep(0.022, 0.072, high));
  color = mix(color, vec3(0.05, 0.045, 0.2), smoothstep(0.05, 0.14, high));
  return color + vec3(1.0, 0.5, 0.16) * 0.55 * exp(-34.0 * toTheSun(vec2(to.x, high)));
}`;

const AWAY = 90;

/** Where a place in slopes from the horizon is on the page: so far away that it stands still when
 *  the reader moves, and behind all of the plane. */
export const FAR_AWAY_GLSL = /* glsl */ `
vec4 farAway(vec2 to) {
  vec4 place = projectionMatrix * modelViewMatrix * vec4(${AWAY}.0 * vec3(to, -1.0), 1.0);
  return vec4(place.xy, 0.9999 * place.w, place.w);
}`;
