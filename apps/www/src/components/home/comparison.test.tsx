// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Comparison } from './comparison.component';

function show() {
  const { container } = render(
    <Comparison
      name="Move the line"
      before={{ src: 'copy.webp', label: 'Copy' }}
      after={{ src: 'original.webp', label: 'Original', alt: 'A sheep' }}
    />,
  );
  const frame = container.firstElementChild;
  const copy = container.querySelector<HTMLElement>('[src="copy.webp"]');
  return { frame, clip: () => copy?.style.clipPath };
}

beforeEach(() => {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(100, 0, 400, 200),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('Comparison', () => {
  it('starts with half of each picture', () => {
    expect(show().clip()).toBe('inset(0 50% 0 0)');
  });

  it('follows the pointer and stops at the edges', () => {
    const { frame, clip } = show();
    if (!frame) {
      throw new Error('nothing rendered');
    }

    fireEvent.pointerMove(frame, { clientX: 200 });
    expect(clip()).toBe('inset(0 75% 0 0)');
    fireEvent.pointerMove(frame, { clientX: 20 });
    expect(clip()).toBe('inset(0 100% 0 0)');
    fireEvent.pointerMove(frame, { clientX: 900 });
    expect(clip()).toBe('inset(0 0% 0 0)');
  });

  it('moves with the keyboard, under its name', () => {
    const { clip } = show();

    fireEvent.change(screen.getByRole('slider', { name: 'Move the line' }), {
      target: { value: '30' },
    });

    expect(clip()).toBe('inset(0 70% 0 0)');
  });

  it('uncovers the whole original with the keyboard', () => {
    const { clip } = show();

    fireEvent.change(screen.getByRole('slider'), { target: { value: '0' } });

    expect(clip()).toBe('inset(0 100% 0 0)');
  });
});
