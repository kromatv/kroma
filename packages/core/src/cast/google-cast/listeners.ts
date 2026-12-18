/** The callbacks a store tells when it changes, in the shape
 *  `useSyncExternalStore` subscribes with. */
export class Listeners {
  private all: ReadonlyArray<() => void> = [];

  /** Adds `listener`, and returns what removes it. */
  readonly add = (listener: () => void): (() => void) => {
    this.all = [...this.all, listener];
    return () => {
      this.all = this.all.filter((other) => other !== listener);
    };
  };

  /** How many are listening. */
  get size(): number {
    return this.all.length;
  }

  /** Calls each one. */
  notify(): void {
    this.all.forEach((listener) => listener());
  }
}
