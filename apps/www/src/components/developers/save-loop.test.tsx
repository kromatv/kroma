// @vitest-environment jsdom

import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { exampleWords } from '#site/lib/developers/example';
import { framesOf } from '#site/lib/developers/save-loop';
import { watchByHand } from '#site/lib/watcher.fixture';
import { m } from '#site/paraglide/messages';
import { SaveLoop } from './save-loop.component';

const FRAME_MS = 70;

vi.mock('@tanstack/react-router', () => ({ useHydrated: () => true }));

const reader = (motion: 'moves' | 'still') =>
  vi.stubGlobal('matchMedia', () => ({ matches: motion === 'still' }));

const button = (container: HTMLElement) =>
  container.querySelector('.dev-app-button-main')?.textContent;

const caret = (container: HTMLElement) => container.querySelector('.code-caret');

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('SaveLoop', () => {
  it('erases the words, writes the new ones, then shows them in KROMA, and starts again', () => {
    reader('moves');
    const { enter } = watchByHand();
    const from = exampleWords('page.pick');
    const to = m.dev_save_words();
    const frames = framesOf({ from, to });
    const { container } = render(<SaveLoop />);

    act(() => enter());
    expect(button(container)).toBe(from);

    act(() => {
      vi.advanceTimersByTime(FRAME_MS * 16);
    });
    expect(caret(container)).not.toBeNull();
    expect(button(container)).toBe(from);

    act(() => {
      vi.advanceTimersByTime(FRAME_MS * (frames - 17));
    });
    expect(caret(container)).toBeNull();
    expect(button(container)).toBe(to);

    act(() => {
      vi.advanceTimersByTime(FRAME_MS);
    });
    expect(button(container)).toBe(from);
  });

  it('stands at its end while it is out of sight, or for less motion', () => {
    reader('still');
    const { enter } = watchByHand();
    const { container } = render(<SaveLoop />);

    act(() => enter());
    act(() => {
      vi.advanceTimersByTime(FRAME_MS * 30);
    });

    expect(button(container)).toBe(m.dev_save_words());
    expect(container.querySelector('.dev-saved-now')).not.toBeNull();
  });
});
