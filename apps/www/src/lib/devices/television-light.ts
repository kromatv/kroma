import { PlaneGeometry, type ShaderMaterial, type Vector4, type WebGLRenderer } from 'three';
import { filmAir } from '#site/lib/devices/film-air';
import { filmHaze } from '#site/lib/devices/film-haze';
import { FilmMirror } from '#site/lib/devices/film-mirror';
import { filmSpill } from '#site/lib/devices/film-spill';
import { TV, TV_HIGH } from '#site/lib/devices/plan';

/** The floor before a television, from the middle of its screen. */
export const FLOOR = new PlaneGeometry(8, 3.2)
  .rotateX(-Math.PI / 2)
  .translate(0, 0.002 - TV_HIGH, 1.6);

/** What the film of a television does to what is around it. */
export class TelevisionLight {
  readonly air: ShaderMaterial;
  readonly haze: ShaderMaterial;
  readonly spill: ShaderMaterial;
  readonly #mirror: FilmMirror;

  constructor(picture: ShaderMaterial, before: readonly Vector4[]) {
    this.#mirror = new FilmMirror(picture);
    const { shown } = this.#mirror;
    this.air = filmAir(shown, TV);
    this.haze = filmHaze(shown, TV);
    this.spill = filmSpill(shown, TV, before);
  }

  draw(renderer: WebGLRenderer): void {
    this.#mirror.draw(renderer);
  }

  dispose(): void {
    this.#mirror.dispose();
    this.air.dispose();
    this.haze.dispose();
    this.spill.dispose();
  }
}
