import { act } from '@testing-library/react';
import { vi } from 'vitest';

type Sight = { isIntersecting: boolean; boundingClientRect: { top: number } };
type Told = (sights: Sight[]) => void;

/** The ends of the lists on the page, which a test brings within reach by hand, `top` pixels under
 *  the top of the window. */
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
  const reach = (top = window.innerHeight) =>
    act(() => {
      watchers.forEach((told) => told([{ isIntersecting: true, boundingClientRect: { top } }]));
      return Promise.resolve();
    });
  return { reach, watched: () => watchers.size };
}
