import { MathUtils } from 'three';

const QUICK = 3;

/** Where the reader points, from -1 to 1 across the window. It comes along smoothly. */
export class Pointing {
  x = 0;
  y = 0;
  #to = { x: 0, y: 0 };

  /** The share of the window from its left, and from its top. */
  point(across: number, down: number): void {
    this.#to = { x: 2 * across - 1, y: 1 - 2 * down };
  }

  step(seconds: number): this {
    this.x = MathUtils.damp(this.x, this.#to.x, QUICK, seconds);
    this.y = MathUtils.damp(this.y, this.#to.y, QUICK, seconds);
    return this;
  }
}
