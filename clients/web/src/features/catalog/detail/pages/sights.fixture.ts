import { act } from '@testing-library/react';
import { vi } from 'vitest';

type Told = (sights: { isIntersecting: boolean }[]) => void;

/** The ends of the lists on the page, which a test brings within reach by hand. */
export function watchSights() {
  const watchers = new Set<Told>();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe = vi.fn();
      readonly #told: Told;
      constructor(told: Told) {
        this.#told = told;
        watchers.add(told);
      }
      disconnect() {
        watchers.delete(this.#told);
      }
    },
  );
  const reach = () =>
    act(() => {
      watchers.forEach((told) => told([{ isIntersecting: true }]));
      return Promise.resolve();
    });
  return { reach, watched: () => watchers.size };
}
