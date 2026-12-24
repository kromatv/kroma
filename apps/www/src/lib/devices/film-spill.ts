import { type IUniform, ShaderMaterial, type Texture, Vector2, Vector4 } from 'three';
import type { Outline } from '#site/lib/devices/outline';
import { SOFT_FILM_GLSL } from '#site/lib/devices/soft-film.glsl';
import { AS_LIGHT_GLSL } from '#site/lib/scene/as-light';
import { RECTANGLE_GLSL } from '#site/lib/scene/rectangle.glsl';
import { ONLY_LIGHT, PLACED_VERTEX } from '#site/lib/scene/shaders';

const MOST = 3;

const NOBODY = new Vector4(0, 0, -100, 0);

const FRAGMENT = /* glsl */ `
${AS_LIGHT_GLSL}
${SOFT_FILM_GLSL}
${RECTANGLE_GLSL}
uniform sampler2D uFilm;
uniform vec2 uHalf;
uniform vec4 uBefore[${MOST}];
varying vec3 vPlace;

float leftBy(vec4 ball) {
  vec3 way = vec3(0.35 * clamp(ball.x, -uHalf.x, uHalf.x), 0.1, 0.0) - vPlace;
  float all = length(way);
  way /= all;
  vec3 to = ball.xyz - vPlace;
  float along = clamp(dot(to, way), 0.0, all);
  float soft = 0.04 + 0.55 * along;
  return smoothstep(-0.6 * soft, soft, length(to - along * way) - ball.w);
}

void main() {
  float seen = lightFrom(uHalf, vPlace, vec3(0.0, 1.0, 0.0));
  for (int one = 0; one < ${MOST}; one++) {
    seen *= leftBy(uBefore[one]);
  }
  vec3 color = softFilm(uFilm, vec2(0.5 + 0.16 * vPlace.x / uHalf.x, 0.42), 6.0);
  vec2 end = 1.0 - smoothstep(vec2(2.4, 1.6), vec2(4.0, 3.2), abs(vPlace.xz));
  gl_FragColor = vec4(1.7 * felt(color) * seen * end.x * end.y, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = asLight(gl_FragColor.rgb);
}`;

/** The light of a television on the floor before it, less what stands there: balls, by where they
 *  are from the middle of the screen and how large. The first three count. */
export function filmSpill(
  film: IUniform<Texture | null>,
  { wide, tall }: Outline,
  before: readonly Vector4[],
): ShaderMaterial {
  const balls = Array.from({ length: MOST }, (_, one) => before[one] ?? NOBODY);
  return new ShaderMaterial({
    ...ONLY_LIGHT,
    vertexShader: PLACED_VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      uFilm: film,
      uHalf: { value: new Vector2(wide / 2, tall / 2) },
      uBefore: { value: balls },
    },
  });
}
