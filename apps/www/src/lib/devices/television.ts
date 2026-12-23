import { ShaderMaterial, type Texture, Uniform } from 'three';
import { CrossFade } from '#site/lib/devices/cross-fade';
import { FLAT_VERTEX } from '#site/lib/scene/shaders';

/** The film fills the top of the picture, as wide as the screen, and the menu lies over it. */
const FRAGMENT = /* glsl */ `
uniform sampler2D uFilm;
uniform sampler2D uBefore;
uniform sampler2D uMenu;
uniform float uNew;
uniform float uBright;
varying vec2 vAt;
const float FILM = 0.64;
const float SHAPE = 16.0 / 9.0 / FILM;
const float SHOT = 960.0 / 402.0;
void main() {
  float down = (1.0 - vAt.y) / FILM;
  vec2 at = vec2(vAt.x, 0.5 + (0.5 - down) * SHOT / SHAPE);
  vec3 film = down < 1.0 ? sRGBTransferEOTF(texture2D(uFilm, at)).rgb : vec3(0.0);
  vec2 inside = mix(vec2(0.002), vec2(0.998), vAt);
  vec4 menu = mix(texture2D(uBefore, inside), texture2D(uMenu, inside), uNew);
  gl_FragColor = vec4(mix(film, menu.rgb, menu.a) * uBright, 1.0);
  #include <colorspace_fragment>
}`;

/** The screen of a television on which KROMA plays a film. */
export class TelevisionPicture extends ShaderMaterial {
  readonly #menu = new CrossFade(6);

  constructor(film: Texture) {
    super({ vertexShader: FLAT_VERTEX, fragmentShader: FRAGMENT });
    this.uniforms = {
      uFilm: new Uniform(film),
      uBefore: this.#menu.before,
      uMenu: this.#menu.shown,
      uNew: this.#menu.arrived,
      uBright: new Uniform(1.12),
    };
  }

  /** Puts a menu over the film. It takes the place of the one before it little by little. */
  show(menu: Texture | undefined, seconds: number): void {
    this.#menu.show(menu, seconds);
  }
}
