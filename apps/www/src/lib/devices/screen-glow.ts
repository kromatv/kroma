import { Color, ShaderMaterial, Uniform, Vector2 } from 'three';
import type { Outline } from '#site/lib/devices/outline';
import { vivid } from '#site/lib/devices/vivid';
import { AS_LIGHT_GLSL } from '#site/lib/scene/as-light';
import { ONLY_LIGHT, PLACED_VERTEX } from '#site/lib/scene/shaders';

const FRAGMENT = /* glsl */ `
${AS_LIGHT_GLSL}
uniform vec3 uColor;
uniform vec2 uHalf;
varying vec3 vPlace;
void main() {
  float far = length(max(abs(vPlace.xy) - uHalf, 0.0)) / uHalf.y;
  float light = 0.045 * exp(-9.0 * far) + 0.075 * exp(-3.4 * far);
  light *= smoothstep(0.0, 0.05, far) * (1.0 - smoothstep(0.7, 1.4, far));
  gl_FragColor = vec4(light * uColor, 1.0);
  #include <colorspace_fragment>
  gl_FragColor = asLight(gl_FragColor.rgb);
}`;

/** How far the glow of a screen reaches, in halves of its height. */
export const REACH = 1.4;

/** The light around a small screen. */
export class ScreenGlow extends ShaderMaterial {
  readonly #color = new Uniform(new Color('#000000'));

  constructor({ wide, tall }: Outline) {
    super({
      ...ONLY_LIGHT,
      vertexShader: PLACED_VERTEX,
      fragmentShader: FRAGMENT,
    });
    this.uniforms = {
      uColor: this.#color,
      uHalf: new Uniform(new Vector2(wide / 2, tall / 2)),
    };
  }

  /** Takes the light of a picture of this mean colour. */
  shine(mean: Color, strength: number): void {
    vivid(mean, this.#color.value).multiplyScalar(strength);
  }
}
