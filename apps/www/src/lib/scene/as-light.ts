/** `asLight(color)` adds a colour to what is behind it, also where that is the page itself. The
 *  grain hides the steps between two dark colours. */
export const AS_LIGHT_GLSL = /* glsl */ `
vec4 asLight(vec3 color) {
  float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec3 light = max(vec3(0.0), color + (grain - 0.5) / 200.0 * step(0.002, dot(color, vec3(1.0))));
  return vec4(light, max(light.r, max(light.g, light.b)));
}
`;
