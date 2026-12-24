import { type IUniform, ShaderMaterial, type Texture, Vector2 } from 'three';
import type { Outline } from '#site/lib/devices/outline';
import { SOFT_FILM_GLSL } from '#site/lib/devices/soft-film.glsl';
import { AS_LIGHT_GLSL } from '#site/lib/scene/as-light';
import { ONLY_LIGHT, PLACED_VERTEX } from '#site/lib/scene/shaders';

const FRAGMENT = /* glsl */ `
${AS_LIGHT_GLSL}
${SOFT_FILM_GLSL}
uniform sampler2D uFilm;
uniform vec2 uHalf;
varying vec3 vPlace;
void main() {
  vec2 edge = clamp(vPlace.xy, -uHalf, uHalf);
  float far = length(vPlace.xy - edge) / uHalf.y;
  vec2 at = 0.5 + 0.5 * clamp(edge / uHalf, -0.94, 0.94);
  vec3 near = softFilm(uFilm, at, 5.0) * exp(-16.0 * far);
  vec3 wide = softFilm(uFilm, mix(vec2(0.5), at, 0.8), 6.0) * exp(-5.0 * far);
  float over = mix(0.3, 1.0, smoothstep(0.0, 0.02, far)) * (1.0 - smoothstep(0.35, 0.6, far));
  gl_FragColor = vec4(over * (0.09 * near + 0.1 * wide), 1.0);
  #include <colorspace_fragment>
  gl_FragColor = asLight(gl_FragColor.rgb);
}`;

/** What a bright screen leaves in a lens: a little of its light over it and around it. */
export function filmHaze(film: IUniform<Texture | null>, { wide, tall }: Outline): ShaderMaterial {
  return new ShaderMaterial({
    ...ONLY_LIGHT,
    vertexShader: PLACED_VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: { uFilm: film, uHalf: { value: new Vector2(wide / 2, tall / 2) } },
  });
}
