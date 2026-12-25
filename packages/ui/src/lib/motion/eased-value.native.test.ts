// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { Animated } from 'react-native';
import { expect, it, vi } from 'vitest';
import { useEasedValue } from './eased-value.hook';

it('sets out from where it is told to, for the value asked', () => {
  const timing = vi.spyOn(Animated, 'timing');

  const { result } = renderHook(() => useEasedValue(1, 200, 0));

  expect(result.current).toMatchObject({ _startingValue: 0 });
  expect(timing).toHaveBeenCalledWith(result.current, expect.objectContaining({ toValue: 1 }));
});
