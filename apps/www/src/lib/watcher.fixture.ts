import { vi } from 'vitest';

/** An IntersectionObserver that a test drives by hand. */
export function watchByHand() {
  let tell: ((entries: { isIntersecting: boolean }[]) => void) | undefined;
  const forget = vi.fn();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe = vi.fn();
      disconnect = forget;
      constructor(answer: typeof tell) {
        tell = answer;
      }
    },
  );
  return {
    forget,
    enter: () => {
      tell?.([{ isIntersecting: true }]);
    },
    leave: () => {
      tell?.([{ isIntersecting: false }]);
    },
  };
}
