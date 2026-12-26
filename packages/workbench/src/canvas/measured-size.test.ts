// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { expect, it } from 'vitest';
import { useMeasuredSize } from './measured-size.hook';

it('keeps the size it holds when a layout says the same again', () => {
  const { result } = renderHook(() => useMeasuredSize());
  const laidOut = (width: number, height: number) =>
    act(() => result.current[1](Object({ nativeEvent: { layout: { width, height } } })));

  laidOut(320, 180);
  const [first] = result.current;
  laidOut(320, 180);
  const [again] = result.current;
  laidOut(320, 200);

  expect(first).toEqual({ width: 320, height: 180 });
  expect(again).toBe(first);
  expect(result.current[0]).toEqual({ width: 320, height: 200 });
});
