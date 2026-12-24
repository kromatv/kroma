/** `lightFrom(half2, at, facing)` is how much of all that a surface sees is a rectangle around
 *  0, of `half2` metres to each side, that looks at +z. From Lambert, "Photometria", 1760. */
export const RECTANGLE_GLSL = /* glsl */ `
vec3 edgeSeen(vec3 one, vec3 other) {
  float flat2 = clamp(dot(one, other), -0.9999, 0.9999);
  return cross(one, other) * acos(flat2) / sqrt(1.0 - flat2 * flat2);
}

float lightFrom(vec2 half2, vec3 at, vec3 facing) {
  vec3 a = normalize(vec3(-half2.x, -half2.y, 0.0) - at);
  vec3 b = normalize(vec3(half2.x, -half2.y, 0.0) - at);
  vec3 c = normalize(vec3(half2.x, half2.y, 0.0) - at);
  vec3 d = normalize(vec3(-half2.x, half2.y, 0.0) - at);
  vec3 all = edgeSeen(a, b) + edgeSeen(b, c) + edgeSeen(c, d) + edgeSeen(d, a);
  return step(0.0, at.z) * max(0.0, -dot(all, facing)) / 6.2831853;
}
`;
