import { act, fireEvent } from '@testing-library/react';
import { vi } from 'vitest';

const HELD_MS = 600;

/** Holds a control down longer than a tap, then lets it go. */
export function longPress(target: HTMLElement) {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  fireEvent.mouseDown(target, { button: 0, buttons: 1 });
  act(() => {
    vi.advanceTimersByTime(HELD_MS);
  });
  fireEvent.mouseUp(target, { button: 0 });
  fireEvent.click(target);
  vi.useRealTimers();
}
