import { describe, expect, it, vi } from 'vitest';
import { onScreen } from './on-screen';

describe('onScreen', () => {
  it('reads the box a browser gives an element, and measures nothing', () => {
    const measureInWindow = vi.fn();

    const rect = onScreen({
      getBoundingClientRect: () => ({ left: 10, top: 20, width: 30, height: 40 }),
      measureInWindow,
    });

    expect(rect).toEqual({ x: 10, y: 20, width: 30, height: 40 });
    expect(measureInWindow).not.toHaveBeenCalled();
  });

  it('measures a view that is in no document', () => {
    const rect = onScreen({ measureInWindow: (answer) => answer(1, 2, 3, 4) });

    expect(rect).toEqual({ x: 1, y: 2, width: 3, height: 4 });
  });

  it('is unknown on a platform that answers later', () => {
    expect(onScreen({ measureInWindow: vi.fn() })).toBeNull();
  });

  it('is unknown before the view is attached', () => {
    expect(onScreen(null)).toBeNull();
  });
});
