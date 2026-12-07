// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useSheetBack } from '#tv/shared/sheet-back.hook';

describe('useSheetBack', () => {
  it('binds nothing where the screen binds no Back', () => {
    const { result } = renderHook(() => useSheetBack({ current: false }, undefined));

    expect(result.current).toBeUndefined();
  });

  it('leaves Back to the sheet while it is up', () => {
    const onBack = vi.fn();
    const { result } = renderHook(() => useSheetBack({ current: true }, onBack));

    const answer = result.current?.();

    expect(answer).toBe(false);
    expect(onBack).not.toHaveBeenCalled();
  });

  it('hands Back to the screen once the sheet is down', () => {
    const onBack = vi.fn(() => undefined);
    const { result } = renderHook(() => useSheetBack({ current: false }, onBack));

    const answer = result.current?.();

    expect(answer).toBeUndefined();
    expect(onBack).toHaveBeenCalledOnce();
  });
});
