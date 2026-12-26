// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useDatePickerControl } from './date-picker-control.hook';

it('tells the app nothing when a tool empties the picker', () => {
  const onValueChange = vi.fn();
  const { result } = renderHook(() => useDatePickerControl({ onValueChange }));

  act(() => {
    result.current.setValue(['2026-11-12']);
    result.current.setValue([]);
  });

  expect(onValueChange.mock.calls.map(([day]) => day)).toEqual(['2026-11-12']);
});
