/** `softFilm(film, at, deep)` is a picture out of focus: `deep` is the level of it that is read. The
 *  steps between two of its pixels are rounded, so that no stripe is seen on a wall. `felt(color)`
 *  is the light it gives: more vivid than it is, and less of it the brighter it is. */
export const SOFT_FILM_GLSL = /* glsl */ `
vec3 softFilm(sampler2D film, vec2 at, float deep) {
  vec2 size = vec2(textureSize(film, int(deep)));
  vec2 place = at * size - 0.5;
  vec2 part = fract(place);
  part = part * part * part * (part * (part * 6.0 - 15.0) + 10.0);
  return textureLod(film, (floor(place) + part + 0.5) / size, deep).rgb;
}

vec3 felt(vec3 color) {
  float grey = dot(color, vec3(0.2126, 0.7152, 0.0722));
  return max(vec3(0.0), mix(vec3(grey), color, 1.45)) / (1.0 + 1.6 * grey);
}
`;
