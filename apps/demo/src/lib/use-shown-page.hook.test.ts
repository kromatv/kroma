// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useShownPage } from '#demo/lib/use-shown-page.hook';

describe('useShownPage', () => {
  it('keeps the address of the first page until the frame shows one', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => useShownPage({ current: null }, '/movies/7'));

    act(() => {
      vi.advanceTimersByTime(1000);
    });

    expect(result.current).toBe('/movies/7');
    expect(location.pathname).toBe('/movies/7');
  });
});
