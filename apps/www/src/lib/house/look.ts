import type { Look } from '#site/lib/house/view';

const FARTHEST = 30;

/** Degrees for a finger that crosses the whole picture. */
const ACROSS = 75;

/** Seconds that the house stays as it was turned. */
const HOLDS = 2.5;

const POINTED = { yaw: 5, pitch: 1.6 } as const;
const SCROLLED = 7;

const QUICK = 9;
const SLOW = 1.4;

function held(value: number, most: number): number {
  return Math.min(most, Math.max(-most, value));
}

/** Turns the house after the finger that drags it, and a little after the pointer and the scroll.
 *  A house left alone comes back to where it was. */
export class Looking {
  #pointed = { x: 0, y: 0 };
  #scrolled = 0;
  #turned = 0;
  #sinceTurned = Number.POSITIVE_INFINITY;
  #now: Look = { yaw: 0, pitch: 0 };

  /** Where the pointer is, from -1 to 1 across the picture: right, then up. */
  point(x: number, y: number): void {
    this.#pointed = { x: held(x, 1), y: held(y, 1) };
  }

  /** How far the picture is from the middle of the window, from -1 to 1. */
  scroll(from: number): void {
    this.#scrolled = held(from, 1);
  }

  /** A finger moved by this share of the picture. */
  drag(share: number): void {
    this.#turned = held(this.#turned - ACROSS * share, FARTHEST);
    this.#sinceTurned = 0;
  }

  /** Where to look from, `seconds` later. */
  step(seconds: number): Look {
    this.#sinceTurned += seconds;
    if (this.#sinceTurned > HOLDS) {
      this.#turned *= Math.exp(-SLOW * seconds);
    }
    const share = 1 - Math.exp(-QUICK * seconds);
    const yaw = this.#turned + POINTED.yaw * this.#pointed.x - SCROLLED * this.#scrolled;
    const pitch = POINTED.pitch * this.#pointed.y;
    this.#now = {
      yaw: this.#now.yaw + (yaw - this.#now.yaw) * share,
      pitch: this.#now.pitch + (pitch - this.#now.pitch) * share,
    };
    return this.#now;
  }
}
