// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { usePopupBack } from '#tv/features/catalog/detail/use-popup-back.hook';

it('leaves the screen on Back while no popup is open', () => {
  const leave = vi.fn();
  const { result } = renderHook(() => usePopupBack(leave));

  result.current.onBack();

  expect(leave).toHaveBeenCalledOnce();
});

it('leaves Back to the popup open on the screen', () => {
  const leave = vi.fn();
  const { result } = renderHook(() => usePopupBack(leave));
  result.current.onPopupChange(true);

  const handled = result.current.onBack();

  expect(handled).toBe(false);
  expect(leave).not.toHaveBeenCalled();
});

it('leaves the screen again once the popup closed', () => {
  const leave = vi.fn();
  const { result } = renderHook(() => usePopupBack(leave));
  result.current.onPopupChange(true);
  result.current.onPopupChange(false);

  result.current.onBack();

  expect(leave).toHaveBeenCalledOnce();
});
