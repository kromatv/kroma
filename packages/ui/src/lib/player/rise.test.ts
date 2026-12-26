// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { RISE_PX, useRise } from './rise.hook';

it('is drawn low and clear for one frame, then rises into place', () => {
  vi.useFakeTimers();
  const { result } = renderHook(() => useRise());
  const before = result.current.copy;

  act(() => {
    vi.advanceTimersToNextFrame();
  });

  expect(before).toMatchObject({ opacity: 0, transform: [{ translateY: RISE_PX }] });
  expect(result.current.copy).toMatchObject({ opacity: 1, transform: [{ translateY: 0 }] });
  expect(result.current.veil).toMatchObject({ opacity: 1 });
});
