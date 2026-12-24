import { type IUniform, ShaderMaterial, type Texture, Vector2 } from 'three';
import type { Outline } from '#site/lib/devices/outline';
import { SOFT_FILM_GLSL } from '#site/lib/devices/soft-film.glsl';
import { airOf } from '#site/lib/scene/shaders';

const NAMES = /* glsl */ `
uniform sampler2D uFilm;
uniform vec2 uHalf;
${SOFT_FILM_GLSL}`;

const LIGHT = /* glsl */ `
  vec2 edge = clamp(vAt, -uHalf, uHalf);
  float far = length(vAt - edge);
  vec2 at = 0.5 + 0.38 * edge / uHalf;
  vec3 color = 0.4 * softFilm(uFilm, at, 6.0);
  for (int look = 0; look < 4; look++) {
    float turn = 1.5707963 * (float(look) + 0.5);
    color += 0.15 * softFilm(uFilm, at + 0.14 * vec2(cos(turn), sin(turn)), 6.0);
  }
  vec3 light = 1.0 * felt(color) * exp(-2.4 * far) / (1.0 + 3.0 * far);`;

/** The air around a television and above the floor, in the light of its film. */
export function filmAir(film: IUniform<Texture | null>, { wide, tall }: Outline): ShaderMaterial {
  return new ShaderMaterial({
    ...airOf({ at: 'position.xy', names: NAMES, light: LIGHT }),
    uniforms: { uFilm: film, uHalf: { value: new Vector2(wide / 2, tall / 2) } },
  });
}
