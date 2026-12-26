// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import type { NumberBounds } from './number-entry';
import { useNumberEntry } from './use-number-entry.hook';

interface Start extends NumberBounds {
  value: number;
  step?: number;
}

function ownedEntry(start: Start) {
  const stored = vi.fn();
  const { result } = renderHook(() => {
    const [value, setValue] = useState(start.value);
    const onValueChange = (next: number) => {
      stored(next);
      setValue(next);
    };
    return { ...useNumberEntry({ ...start, value, onValueChange }), setValue };
  });
  return { result, stored };
}

describe('the text of a numeric entry', () => {
  it('stores what is typed as it is typed, bounds or not', () => {
    const { result, stored } = ownedEntry({ value: 64, min: 64 });

    act(() => result.current.edit('1'));

    expect(result.current.text).toBe('1');
    expect(stored).toHaveBeenCalledWith(1);
  });

  it('stores nothing while it is empty or unfinished', () => {
    const { result, stored } = ownedEntry({ value: 64 });

    act(() => result.current.edit(''));
    act(() => result.current.edit('-'));

    expect(result.current.text).toBe('-');
    expect(stored).not.toHaveBeenCalled();
  });

  it('comes back inside its bounds when it settles', () => {
    const { result, stored } = ownedEntry({ value: 64, min: 64 });
    act(() => result.current.edit('15'));

    act(() => result.current.settle());

    expect(result.current.text).toBe('64');
    expect(stored).toHaveBeenLastCalledWith(64);
  });

  it('shows the number it holds again when it settles empty', () => {
    const { result, stored } = ownedEntry({ value: 64 });
    act(() => result.current.edit(''));

    act(() => result.current.settle());

    expect(result.current.text).toBe('64');
    expect(stored).not.toHaveBeenCalled();
  });

  it('follows a value changed from outside', () => {
    const { result } = ownedEntry({ value: 64 });

    act(() => result.current.setValue(80));

    expect(result.current.text).toBe('80');
  });

  it('stays empty when it was emptied and the value outside becomes 0', () => {
    const { result } = ownedEntry({ value: 64 });
    act(() => result.current.edit(''));

    act(() => result.current.setValue(0));

    expect(result.current.text).toBe('');
  });

  it('keeps the text as typed when it says the same number in other digits', () => {
    const { result, stored } = ownedEntry({ value: 1 });

    act(() => result.current.edit('1.50'));

    expect(result.current.text).toBe('1.50');
    expect(stored).toHaveBeenCalledWith(1.5);
  });
});

describe('a step of a numeric entry', () => {
  it('goes one up or down when no step is given', () => {
    const { result, stored } = ownedEntry({ value: 3 });

    act(() => result.current.nudge(-1));
    act(() => result.current.nudge(1));

    expect(stored.mock.calls).toEqual([[2], [3]]);
  });

  it('keeps to the decimal places of its step', () => {
    const { result, stored } = ownedEntry({ value: 0.7, step: 0.1 });

    act(() => result.current.nudge(1));

    expect(result.current.text).toBe('0.8');
    expect(stored).toHaveBeenCalledWith(0.8);
  });

  it('stops at a bound and says nothing there', () => {
    const { result, stored } = ownedEntry({ value: 10, max: 10 });

    act(() => result.current.nudge(1));

    expect(result.current.text).toBe('10');
    expect(stored).not.toHaveBeenCalled();
  });
});
