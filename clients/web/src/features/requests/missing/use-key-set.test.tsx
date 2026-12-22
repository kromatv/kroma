// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useKeySet } from './use-key-set.hook';

describe('a set of row keys', () => {
  it('takes several keys at a time, each once', () => {
    const { result } = renderHook(useKeySet);

    act(() => result.current.add(['a', 'b']));
    act(() => result.current.add(['b', 'c']));

    expect([...result.current.keys]).toEqual(['a', 'b', 'c']);
  });

  it('drops the keys named and keeps the others', () => {
    const { result } = renderHook(useKeySet);
    act(() => result.current.add(['a', 'b', 'c']));

    act(() => result.current.drop(['a', 'c', 'z']));

    expect([...result.current.keys]).toEqual(['b']);
  });

  it('holds every change made before it is drawn again', () => {
    const { result } = renderHook(useKeySet);

    act(() => {
      result.current.add(['a']);
      result.current.add(['b']);
      result.current.drop(['a']);
    });

    expect([...result.current.keys]).toEqual(['b']);
  });

  it('is empty once cleared', () => {
    const { result } = renderHook(useKeySet);
    act(() => result.current.add(['a']));

    act(() => result.current.clear());

    expect(result.current.keys.size).toBe(0);
  });
});
