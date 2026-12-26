// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useFrameCorner } from './frame-corner.hook';

it('is square where nothing around the table is rounded', () => {
  const { result } = renderHook(() => useFrameCorner('framed'));

  expect(result.current).toBe(0);
});
