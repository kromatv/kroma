import { type IUniform, ShaderMaterial, type Texture, Vector2 } from 'three';
import type { Outline } from '#site/lib/devices/outline';
import { airOf } from '#site/lib/scene/shaders';

const NAMES = /* glsl */ `
uniform sampler2D uFilm;
uniform vec2 uHalf;`;

const LIGHT = /* glsl */ `
  vec2 edge = clamp(vAt, -uHalf, uHalf);
  float far = length(vAt - edge);
  vec3 color = vec3(0.0);
  for (int look = 0; look < 9; look++) {
    vec2 beside = vec2(mod(float(look), 3.0), floor(float(look) / 3.0)) - 1.0;
    color += textureLod(uFilm, 0.5 + 0.4 * edge / uHalf + 0.1 * beside, 5.0).rgb / 9.0;
  }
  float grey = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color = max(vec3(0.0), mix(vec3(grey), color, 1.45));
  vec3 light = 0.8 * color * exp(-2.4 * far) / (1.0 + 3.0 * far);`;

/** The air around a television and above the floor, in the light of its film. */
export function filmAir(film: IUniform<Texture | null>, { wide, tall }: Outline): ShaderMaterial {
  return new ShaderMaterial({
    ...airOf({ at: 'position.xy', names: NAMES, light: LIGHT }),
    uniforms: { uFilm: film, uHalf: { value: new Vector2(wide / 2, tall / 2) } },
  });
}
