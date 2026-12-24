import { type Color, RectAreaLight, Vector3 } from 'three';
import type { Outline } from '#site/lib/devices/outline';
import { vivid } from '#site/lib/devices/vivid';
import { readLobes } from '#site/lib/scene/lobes';

const SIZE = new Vector3();

/** What a screen throws on all that is before it. */
export class ScreenLight extends RectAreaLight {
  readonly #outline: Outline;

  constructor(outline: Outline) {
    readLobes();
    super('#000000', 1, outline.wide, outline.tall);
    this.#outline = outline;
    this.rotation.y = Math.PI;
  }

  /** Takes the colour of the picture, `strength` times as strong. */
  shine(color: Color, strength: number): void {
    vivid(color, this.color);
    this.intensity = strength;
    this.getWorldScale(SIZE);
    this.width = this.#outline.wide * SIZE.x;
    this.height = this.#outline.tall * SIZE.y;
  }
}
