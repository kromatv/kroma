// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useHold } from './use-hero-pager.hook';

describe('what holds the hero where it is', () => {
  it('is a mouse over it', () => {
    const { result } = renderHook(useHold);

    act(() => result.current.box.onPointerEnter({ pointerType: 'mouse' }));

    expect(result.current.held).toBe(true);
  });

  it('lets go once the mouse leaves', () => {
    const { result } = renderHook(useHold);
    act(() => result.current.box.onPointerEnter({ pointerType: 'mouse' }));

    act(() => result.current.box.onPointerLeave({ pointerType: 'mouse' }));

    expect(result.current.held).toBe(false);
  });

  it('is never a finger passing over it', () => {
    const { result } = renderHook(useHold);

    act(() => result.current.box.onPointerEnter({ pointerType: 'touch' }));

    expect(result.current.held).toBe(false);
  });

  it('is a drag of its pages', () => {
    const { result } = renderHook(useHold);

    act(() => result.current.scroll.onScrollBeginDrag());

    expect(result.current.held).toBe(true);
  });

  it('lets go once the drag ends', () => {
    const { result } = renderHook(useHold);
    act(() => result.current.scroll.onScrollBeginDrag());

    act(() => result.current.scroll.onScrollEndDrag());

    expect(result.current.held).toBe(false);
  });

  it('lets go once the focus leaves it', () => {
    const { result } = renderHook(useHold);
    act(() => result.current.box.onFocus());

    act(() => result.current.box.onBlur());

    expect(result.current.held).toBe(false);
  });
});
