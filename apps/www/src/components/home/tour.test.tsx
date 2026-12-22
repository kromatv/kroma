// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Tour } from './tour.component';

let read: (at: number) => void;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Tour', () => {
  it('uncovers the screen of the chapter being read, and keeps the ones before', () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        items: Element[] = [];
        observe = (item: Element) => this.items.push(item);
        disconnect = vi.fn();
        constructor(tell: (entries: { target?: Element; isIntersecting: boolean }[]) => void) {
          read = (at) => {
            tell([{ target: this.items[at], isIntersecting: true }]);
          };
        }
      },
    );
    const { container } = render(<Tour />);
    const ahead = () => container.querySelectorAll('.tour-shot-ahead').length;
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(4);
    expect(ahead()).toBe(3);

    act(() => read(2));

    expect(ahead()).toBe(1);
  });
});
