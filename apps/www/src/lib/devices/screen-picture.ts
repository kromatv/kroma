import { ShaderMaterial, type Texture, Uniform, Vector4 } from 'three';
import { CrossFade } from '#site/lib/devices/cross-fade';
import type { Outline } from '#site/lib/devices/outline';
import { FLAT_VERTEX } from '#site/lib/scene/shaders';

const FRAGMENT = /* glsl */ `
uniform sampler2D uBefore;
uniform sampler2D uAfter;
uniform float uNew;
uniform vec4 uOutline;
varying vec2 vAt;
const float CRISP = -0.5;
void main() {
  vec2 half2 = 0.5 * uOutline.xy;
  float round = vAt.y < 0.5 ? uOutline.w : uOutline.z;
  vec2 corner = abs((vAt - 0.5) * uOutline.xy) - half2 + round;
  float off = length(max(corner, 0.0)) + min(max(corner.x, corner.y), 0.0) - round;
  float there = 1.0 - smoothstep(-fwidth(off), 0.0, off);
  vec3 color = mix(texture2D(uBefore, vAt, CRISP).rgb, texture2D(uAfter, vAt, CRISP).rgb, uNew);
  gl_FragColor = vec4(1.06 * color, there);
  #include <colorspace_fragment>
}`;

/** What the screen of a laptop, a tablet or a phone shows. */
export class ScreenPicture extends ShaderMaterial {
  readonly #fade = new CrossFade(5);

  constructor({ wide, tall, round, below = round }: Outline) {
    super({ vertexShader: FLAT_VERTEX, fragmentShader: FRAGMENT, transparent: true });
    this.uniforms = {
      uBefore: this.#fade.before,
      uAfter: this.#fade.shown,
      uNew: this.#fade.arrived,
      uOutline: new Uniform(new Vector4(wide, tall, round, below)),
    };
  }

  /** The picture that is on, or on its way. */
  get shown(): Uniform<Texture | null> {
    return this.#fade.shown;
  }

  /** Puts a picture on the screen. It takes the place of the one before it little by little. */
  show(picture: Texture | undefined, seconds: number): void {
    this.#fade.show(picture, seconds);
  }
}
