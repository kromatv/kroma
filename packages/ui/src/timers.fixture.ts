import { act } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

/** Runs every test of the file on fake timers. */
export function fakeTimers(): void {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });
}

/** Lets `ms` go by, and React draw what it changed. */
export function pass(ms: number): void {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}
