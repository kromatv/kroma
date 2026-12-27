// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { usePreparingIds } from './preparing.hook';

it('draws nothing again when the server says once more that it makes a title', () => {
  const { result } = renderHook(() => usePreparingIds());
  act(() => result.current.preparing('heat'));
  const { preparingIds } = result.current;

  act(() => result.current.preparing('heat'));

  expect(result.current.preparingIds).toBe(preparingIds);
  expect(preparingIds).toEqual(['heat']);
});
