// @vitest-environment jsdom

import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type Listener = () => void;

interface FakeNative {
  addListener: (name: string, listener: Listener) => { remove: () => void };
}

const env: { native: FakeNative | null } = vi.hoisted(() => ({ native: null }));

vi.mock('expo', () => ({
  requireOptionalNativeModule: () => env.native,
}));

function fakeNative() {
  const listeners = new Map<Listener, string>();
  env.native = {
    addListener: (name, listener) => {
      listeners.set(listener, name);
      return { remove: () => listeners.delete(listener) };
    },
  };
  return {
    press: () => listeners.forEach((name, listener) => name === 'onPress' && listener()),
    listening: () => listeners.size,
  };
}

async function load() {
  vi.resetModules();
  return import('./escape-key.hook.ts');
}

beforeEach(() => {
  env.native = null;
});

describe('Escape on a hardware keyboard', () => {
  it('reaches nobody on a build without the native half', async () => {
    const { useKeyboardEscape } = await load();
    const onEscape = vi.fn();

    const render = () => renderHook(() => useKeyboardEscape(onEscape));

    expect(render).not.toThrow();
    expect(onEscape).not.toHaveBeenCalled();
  });

  it('calls back each time the native half hears it', async () => {
    const keyboard = fakeNative();
    const { useKeyboardEscape } = await load();
    const onEscape = vi.fn();
    renderHook(() => useKeyboardEscape(onEscape));

    keyboard.press();
    keyboard.press();

    expect(onEscape).toHaveBeenCalledTimes(2);
  });

  it('calls the latest callback it was given', async () => {
    const keyboard = fakeNative();
    const { useKeyboardEscape } = await load();
    const first = vi.fn();
    const latest = vi.fn();
    const { rerender } = renderHook(({ onEscape }) => useKeyboardEscape(onEscape), {
      initialProps: { onEscape: first },
    });
    rerender({ onEscape: latest });

    keyboard.press();

    expect(latest).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
  });

  it('stops listening once it unmounts', async () => {
    const keyboard = fakeNative();
    const { useKeyboardEscape } = await load();
    const { unmount } = renderHook(() => useKeyboardEscape(vi.fn()));

    unmount();

    expect(keyboard.listening()).toBe(0);
  });
});
