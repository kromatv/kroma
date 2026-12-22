// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useFocusHolder } from '#tv/features/catalog/detail/use-focus-holder.hook';

const buttons = (onFocus?: () => void) =>
  renderHook(() => useFocusHolder<'play' | 'report'>(onFocus));

describe('which control has the focus', () => {
  it('is none until one takes it, and none again once it leaves', () => {
    const { result } = buttons();
    const before = result.current.holder;

    act(() => result.current.watch('play').onFocus());
    const during = result.current.holder;
    act(() => result.current.watch('play').onBlur());

    expect([before, during, result.current.holder]).toEqual([null, 'play', null]);
  });

  it('stays the next one when the blur of the last lands after it', () => {
    const { result } = buttons();
    act(() => result.current.watch('play').onFocus());

    act(() => {
      result.current.watch('report').onFocus();
      result.current.watch('play').onBlur();
    });

    expect(result.current.holder).toBe('report');
  });

  it('tells of every arrival', () => {
    const onFocus = vi.fn();
    const { result } = buttons(onFocus);

    act(() => result.current.watch('play').onFocus());
    act(() => result.current.watch('report').onFocus());

    expect(onFocus).toHaveBeenCalledTimes(2);
  });
});
