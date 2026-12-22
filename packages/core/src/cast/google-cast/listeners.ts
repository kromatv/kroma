/** The callbacks a store tells when it changes, in the shape
 *  `useSyncExternalStore` subscribes with. Each is told `T`, nothing by
 *  default. */
export class Listeners<T = void> {
  private all: ReadonlyArray<(told: T) => void> = [];

  /** Adds `listener`, and returns what removes it. */
  readonly add = (listener: (told: T) => void): (() => void) => {
    this.all = [...this.all, listener];
    return () => {
      this.all = this.all.filter((other) => other !== listener);
    };
  };

  /** How many are listening. */
  get size(): number {
    return this.all.length;
  }

  /** Calls each one with `told`. */
  notify(told: T): void {
    this.all.forEach((listener) => listener(told));
  }
}
