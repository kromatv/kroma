// @vitest-environment jsdom
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { keyboardOverlap, useKeyboardInset } from './keyboard-inset';
import { fireKeyboard, listenToKeyboard } from './keyboard-inset.fixture';

describe('keyboardOverlap', () => {
  it('reaches from the top of the keyboard to the bottom of the window', () => {
    expect(keyboardOverlap(508, 844)).toBe(336);
  });

  it('is nothing for a keyboard that sits below the window', () => {
    expect(keyboardOverlap(900, 844)).toBe(0);
  });

  it('is nothing for a keyboard that reports no position', () => {
    expect(keyboardOverlap(0, 844)).toBe(0);
  });
});

describe('useKeyboardInset', () => {
  it('is nothing while no keyboard is shown', () => {
    listenToKeyboard();

    const { result } = renderHook(() => useKeyboardInset());

    expect(result.current).toBe(0);
  });

  it('follows the keyboard as it opens', () => {
    const listeners = listenToKeyboard();
    const { result } = renderHook(() => useKeyboardInset());

    fireKeyboard(listeners, 'keyboardWillShow', 508);

    expect(result.current).toBe(336);
  });

  it('hears the keyboard a platform only reports once it is shown', () => {
    const listeners = listenToKeyboard();
    const { result } = renderHook(() => useKeyboardInset());

    fireKeyboard(listeners, 'keyboardDidShow', 564);

    expect(result.current).toBe(280);
  });

  it('falls back to nothing as the keyboard closes', () => {
    const listeners = listenToKeyboard();
    const { result } = renderHook(() => useKeyboardInset());
    fireKeyboard(listeners, 'keyboardWillShow', 508);

    fireKeyboard(listeners, 'keyboardDidHide', 0);

    expect(result.current).toBe(0);
  });

  it('stops listening once it unmounts', () => {
    const listeners = listenToKeyboard();
    const { unmount } = renderHook(() => useKeyboardInset());

    unmount();

    expect(listeners.size).toBe(0);
  });
});
