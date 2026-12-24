/** Where a reader goes on a page: `past` is so fast that they stop at nothing of it. */
export type Way = 'down' | 'up' | 'past';

/** Screens. A smaller step the other way is not a turn. */
const STEP_BACK = 0.25;

/** Screens a second. */
const FLIES = 4;

/** Milliseconds, the least that tell a speed. */
const A_WHILE = 50;

/** Milliseconds without a move, after which the reader has stopped. */
const STOPPED = 120;

/** Follows a reader through the page, in the shape of a store that `useSyncExternalStore` takes. */
export class Travel {
  #heading: 'down' | 'up' = 'down';
  #isPast = false;
  #turn = 0;
  #from: { place: number; at: number } | undefined;

  readonly way = (): Way => (this.#isPast ? 'past' : this.#heading);

  readonly follow = (changed: () => void): (() => void) => {
    let stop: ReturnType<typeof setTimeout> | undefined;
    const moved = () => {
      this.#move(scrollY / innerHeight, performance.now());
      changed();
      clearTimeout(stop);
      stop = setTimeout(() => {
        this.#rest();
        changed();
      }, STOPPED);
    };
    addEventListener('scroll', moved, { passive: true });
    return () => {
      clearTimeout(stop);
      removeEventListener('scroll', moved);
    };
  };

  #move(place: number, at: number): void {
    if (Math.abs(place - this.#turn) >= STEP_BACK) {
      this.#heading = place > this.#turn ? 'down' : 'up';
      this.#turn = place;
    }
    this.#from ??= { place, at };
    const passed = at - this.#from.at;
    if (passed >= A_WHILE) {
      this.#isPast = (1000 * Math.abs(place - this.#from.place)) / passed > FLIES;
      this.#from = { place, at };
    }
  }

  #rest(): void {
    this.#isPast = false;
    this.#from = undefined;
  }
}
