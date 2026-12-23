import { vi } from 'vitest';

interface Entry {
  isIntersecting: boolean;
}

type Answer = (entries: Entry[]) => void;

/** The IntersectionObservers of a page, that a test drives by hand all at once. */
export function watchByHand() {
  const answers: Answer[] = [];
  const forget = vi.fn();
  const tell = (entry: Entry) => {
    for (const answer of answers) {
      answer([entry]);
    }
  };
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe = vi.fn();
      disconnect = forget;
      constructor(answer: Answer) {
        answers.push(answer);
      }
    },
  );
  return {
    forget,
    enter: () => tell({ isIntersecting: true }),
    leave: () => tell({ isIntersecting: false }),
  };
}
