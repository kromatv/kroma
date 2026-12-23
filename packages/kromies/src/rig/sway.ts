import type { Vector3 } from 'three';

const CATCHES_UP = 11;

const SHARE = 0.4;

/** Metres. */
const MOST = 0.009;

/** Hairs come after the body that carries them, as those of a real plush do. */
export class Sway {
  readonly #behind: Vector3;
  #late: Vector3 | undefined;

  /** `behind` is told how far the ends of the hairs are from where the body has them. */
  constructor(behind: Vector3) {
    this.#behind = behind;
  }

  /** Goes on, now that the body is at this place. */
  follow(place: Vector3, seconds: number): void {
    this.#late ??= place.clone();
    this.#late.lerp(place, 1 - Math.exp(-CATCHES_UP * seconds));
    this.#behind.subVectors(this.#late, place).multiplyScalar(SHARE).clampLength(0, MOST);
  }
}
