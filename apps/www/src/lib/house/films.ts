import { Color, MathUtils, ShaderMaterial, type Texture, Uniform } from 'three';
import { SCENES } from '#site/lib/reel';

const VERTEX = /* glsl */ `
varying vec2 vAt;
void main() {
  vAt = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAGMENT = /* glsl */ `
uniform sampler2D uFilms;
uniform float uBefore;
uniform float uFilm;
uniform float uNew;
uniform float uWelcome;
varying vec2 vAt;
vec3 film(float index) {
  vec2 at = mix(vec2(0.004), vec2(0.996), vAt);
  return texture2D(uFilms, vec2((at.x + index) / ${SCENES.length}.0, at.y)).rgb;
}
void main() {
  vec3 seen = mix(film(uBefore), film(uFilm), uNew);
  gl_FragColor = vec4(seen * (1.15 + 0.35 * uWelcome), 1.0);
  #include <colorspace_fragment>
}`;

const SECONDS = 6;
const PACE = 5;

/** The television of the living room, on which one film follows the other. */
export class Films extends ShaderMaterial {
  /** The colour of the light of the film that is on. */
  readonly light = new Color(SCENES[0]?.light);
  #seconds = 0;
  readonly #next = new Color();
  readonly #shown = {
    uBefore: new Uniform(0),
    uFilm: new Uniform(0),
    uNew: new Uniform(1),
    uWelcome: new Uniform(0),
  };

  constructor(films: Texture) {
    super({ vertexShader: VERTEX, fragmentShader: FRAGMENT });
    this.uniforms = { uFilms: new Uniform(films), ...this.#shown };
  }

  /** Goes on with the film, on a television that is `welcome` brighter than usual. */
  step(seconds: number, welcome: number): void {
    this.#seconds += seconds;
    const { uBefore, uFilm, uNew, uWelcome } = this.#shown;
    const film = Math.floor(this.#seconds / SECONDS) % SCENES.length;
    if (film !== uFilm.value) {
      uBefore.value = uFilm.value;
      uFilm.value = film;
      uNew.value = 0;
    }
    uNew.value = MathUtils.damp(uNew.value, 1, PACE, seconds);
    uWelcome.value = welcome;
    this.light.lerp(this.#next.set(SCENES[film]?.light ?? '#fff'), 1 - Math.exp(-PACE * seconds));
  }
}
