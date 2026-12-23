// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { useResetWhenOff } from '#tv/shared/switched-off.hook';

afterEach(cleanup);

describe('useResetWhenOff', () => {
  it.each([true, false])('resets nothing at first, on or off (%s)', (on) => {
    const reset = vi.fn();

    renderHook(() => useResetWhenOff({ on, reset }));

    expect(reset).not.toHaveBeenCalled();
  });

  it('resets once each time it is switched off, and never when switched on', () => {
    const reset = vi.fn();
    const { rerender } = renderHook((on) => useResetWhenOff({ on, reset }), { initialProps: true });

    for (const on of [false, false, true, true, false]) {
      rerender(on);
    }

    expect(reset).toHaveBeenCalledTimes(2);
  });
});
