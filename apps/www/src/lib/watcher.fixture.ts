import { vi } from 'vitest';

interface Entry {
  isIntersecting: boolean;
}

type Answer = (entries: Entry[]) => void;

interface Watcher {
  answer: Answer;
  margin?: string;
}

/** The IntersectionObservers of a page, that a test drives by hand: all at once, or only those
 *  that look this far around the screen. */
export function watchByHand() {
  const watchers: Watcher[] = [];
  const forget = vi.fn();
  const tell = (entry: Entry, around?: string) => {
    for (const { answer, margin } of watchers) {
      if (!around || margin === around) {
        answer([entry]);
      }
    }
  };
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe = vi.fn();
      disconnect = forget;
      constructor(answer: Answer, { rootMargin: margin }: IntersectionObserverInit = {}) {
        watchers.push({ answer, margin });
      }
    },
  );
  return {
    forget,
    enter: (around?: string) => tell({ isIntersecting: true }, around),
    leave: (around?: string) => tell({ isIntersecting: false }, around),
  };
}
