import { Listeners } from '../cast/google-cast/listeners';

/** A state its readers watch. `subscribe` and `snapshot` are the shape
 * `useSyncExternalStore` takes; `change` replaces the state and tells every
 * watcher. */
export class Watched<S> {
  private readonly watchers = new Listeners();
  private current: S;

  constructor(initial: S) {
    this.current = initial;
  }

  readonly subscribe = (watcher: () => void): (() => void) => this.watchers.add(watcher);

  readonly snapshot = (): S => this.current;

  protected get state(): S {
    return this.current;
  }

  protected change(state: S): void {
    this.current = state;
    this.watchers.notify();
  }
}
