import { vi } from 'vitest';

interface Entry {
  isIntersecting: boolean;
}

type Answer = (entries: Entry[]) => void;

interface Watcher {
  answer: Answer;
  margin?: string;
}

function watcherClass(watchers: Set<Watcher>, forget: () => void) {
  return class {
    observe = vi.fn();
    readonly #watcher: Watcher;
    constructor(answer: Answer, { rootMargin: margin }: IntersectionObserverInit = {}) {
      this.#watcher = { answer, margin };
      watchers.add(this.#watcher);
    }
    disconnect() {
      forget();
      watchers.delete(this.#watcher);
    }
  };
}

/** The IntersectionObservers of a page, that a test drives by hand: all at once, or only those
 *  that look this far around the screen. */
export function watchByHand() {
  const watchers = new Set<Watcher>();
  const forget = vi.fn();
  const tell = (entry: Entry, around?: string) => {
    for (const { answer, margin } of watchers) {
      if (!around || margin === around) {
        answer([entry]);
      }
    }
  };
  vi.stubGlobal('IntersectionObserver', watcherClass(watchers, forget));
  return {
    forget,
    enter: (around?: string) => tell({ isIntersecting: true }, around),
    leave: (around?: string) => tell({ isIntersecting: false }, around),
  };
}
