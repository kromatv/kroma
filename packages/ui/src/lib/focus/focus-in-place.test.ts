// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import { focusInPlace, readsPreventScroll } from './focus-in-place';

afterEach(() => {
  document.body.replaceChildren();
});

function scrolled(top: number, left: number) {
  const box = document.createElement('div');
  const button = document.createElement('button');
  box.append(button);
  document.body.append(box);
  box.scrollTop = top;
  box.scrollLeft = left;
  return { box, button };
}

describe('focusInPlace', () => {
  it('puts back a scroller the engine moved to show the element', () => {
    const { box, button } = scrolled(120, 40);
    button.addEventListener('focus', () => {
      box.scrollTop = 0;
      box.scrollLeft = 0;
    });

    focusInPlace(button);

    expect(document.activeElement).toBe(button);
    expect([box.scrollTop, box.scrollLeft]).toEqual([120, 40]);
  });

  it.each([
    [0, 70],
    [30, 0],
  ])('puts back a window the engine moved by %i, %i', (x, y) => {
    const { button } = scrolled(0, 0);
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const across = vi.spyOn(window, 'scrollX', 'get').mockReturnValue(5);
    const down = vi.spyOn(window, 'scrollY', 'get').mockReturnValue(9);
    button.addEventListener('focus', () => {
      across.mockReturnValue(5 + x);
      down.mockReturnValue(9 + y);
    });

    focusInPlace(button);

    expect(scrollTo.mock.calls).toEqual([[5, 9]]);
  });

  it('focuses an element whose document no window shows', () => {
    const page = document.implementation.createHTMLDocument();
    const button = page.createElement('button');
    page.body.append(button);
    const focus = vi.spyOn(button, 'focus');

    focusInPlace(button);

    expect(focus).toHaveBeenCalledTimes(1);
  });
});

describe('readsPreventScroll', () => {
  it('is true of an engine that asks for the option', () => {
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation((options) => {
      expect(options?.preventScroll).toBe(true);
    });

    expect(readsPreventScroll(document)).toBe(true);
  });

  it('is false of an engine that ignores it', () => {
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(() => undefined);

    expect(readsPreventScroll(document)).toBe(false);
  });
});
