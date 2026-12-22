// @vitest-environment jsdom

import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useActive } from './use-active.hook.ts';

let cross: (at: number, isIntersecting: boolean) => void;
const forget = vi.fn();

function Chapters() {
  const { list, active } = useActive<HTMLUListElement>();
  return (
    <>
      <output>{active}</output>
      <ul ref={list}>
        <li>One</li>
        <li>Two</li>
        <li>Three</li>
      </ul>
    </>
  );
}

beforeEach(() => {
  forget.mockClear();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      items: Element[] = [];
      observe = (item: Element) => this.items.push(item);
      disconnect = forget;
      constructor(tell: (entries: { target?: Element; isIntersecting: boolean }[]) => void) {
        cross = (at, isIntersecting) => tell([{ target: this.items[at], isIntersecting }]);
      }
    },
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('useActive', () => {
  it('starts on the first chapter and follows the one in the middle of the window', () => {
    render(<Chapters />);
    expect(screen.getByRole('status').textContent).toBe('0');

    act(() => cross(2, true));

    expect(screen.getByRole('status').textContent).toBe('2');
  });

  it('stays on a chapter that leaves until another one arrives', () => {
    render(<Chapters />);
    act(() => cross(1, true));

    act(() => cross(1, false));

    expect(screen.getByRole('status').textContent).toBe('1');
  });

  it('stops watching once it unmounts', () => {
    render(<Chapters />).unmount();

    expect(forget).toHaveBeenCalledTimes(1);
  });
});
