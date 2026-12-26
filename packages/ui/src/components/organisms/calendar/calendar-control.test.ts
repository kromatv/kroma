// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { useCalendarControl } from './calendar-control.hook';

it('tells the app nothing when a tool empties a calendar of one day', () => {
  const onValueChange = vi.fn();
  const { result } = renderHook(() => useCalendarControl({ onValueChange }, '2026-11-29'));

  act(() => {
    result.current.setValue(['2026-11-12']);
    result.current.setValue([]);
  });

  expect(onValueChange.mock.calls.map(([day]) => day)).toEqual(['2026-11-12']);
});
