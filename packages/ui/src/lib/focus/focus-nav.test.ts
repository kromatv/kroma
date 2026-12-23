// @vitest-environment jsdom
//
// The browser targets' half of the remote: Back, the transport keys, and the
// auto-repeat guard. Directional movement is covered in focusable.test.tsx.

import { act, cleanup, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createInputTestHost } from '#ui/testing-input';
import { createFocusEntry, FocusEntryProvider } from './focus-entry';
import { useFocusNav } from './focus-nav.hook.web';

// jsdom returns a zero rect for every element and has no scrollIntoView, so both
// are stubbed.
function rect(left: number, top: number, w: number, h: number): DOMRect {
  return {
    left,
    top,
    width: w,
    height: h,
    right: left + w,
    bottom: top + h,
    x: left,
    y: top,
    toJSON: () => ({}),
  };
}

function focusable(id: string, r: DOMRect): HTMLButtonElement {
  const el = document.createElement('button');
  el.id = id;
  el.setAttribute('data-focus', '');
  el.getBoundingClientRect = () => r;
  document.body.appendChild(el);
  return el;
}

/** A 2x2 grid of focusables:  a b / c d  (100px cells, 100px gaps). */
function grid2x2() {
  const a = focusable('a', rect(0, 0, 100, 100));
  const b = focusable('b', rect(200, 0, 100, 100));
  const c = focusable('c', rect(0, 200, 100, 100));
  const d = focusable('d', rect(200, 200, 100, 100));
  return { a, b, c, d };
}

function key(k: string, init: KeyboardEventInit = {}) {
  act(() => {
    window.dispatchEvent(
      new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...init }),
    );
  });
}

beforeEach(() => {
  document.body.innerHTML = '';
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => {
  cleanup();
  document.body.innerHTML = '';
  vi.restoreAllMocks();
});

describe('useFocusNav handlers', () => {
  it('invokes onBack on Back and onPlayPause on a media key', () => {
    grid2x2();
    const onBack = vi.fn();
    const onPlayPause = vi.fn();
    renderHook(() => useFocusNav({ onBack, onPlayPause }));
    key('Escape');
    expect(onBack).toHaveBeenCalledTimes(1);
    key('MediaPlayPause');
    expect(onPlayPause).toHaveBeenCalledTimes(1);
  });

  it('swallows a held OK so the browser cannot re-activate the button', () => {
    grid2x2();
    renderHook(() => useFocusNav({}));
    const repeat = new KeyboardEvent('keydown', {
      key: 'Enter',
      repeat: true,
      bubbles: true,
      cancelable: true,
    });
    act(() => {
      window.dispatchEvent(repeat);
    });
    expect(repeat.defaultPrevented).toBe(true);

    // A single press is left alone: the <button> activates natively.
    const press = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    act(() => {
      window.dispatchEvent(press);
    });
    expect(press.defaultPrevented).toBe(false);
  });
});

const consume = (e: Event) => e.preventDefault();

describe('useFocusNav and a key another listener already consumed', () => {
  it('leaves a Back the typing bridge turned into a delete alone', () => {
    grid2x2();
    const onBack = vi.fn();
    window.addEventListener('keydown', consume);
    try {
      renderHook(() => useFocusNav({ onBack }));
      key('Escape');
      expect(onBack).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', consume);
    }
  });
});

describe('useFocusNav with an overlay over a screen', () => {
  it('offers Back to the newest first', () => {
    const screen = vi.fn();
    const overlay = vi.fn();
    renderHook(() => useFocusNav({ onBack: screen }));
    renderHook(() => useFocusNav({ onBack: overlay }));

    key('Escape');

    expect(overlay).toHaveBeenCalledTimes(1);
    expect(screen).not.toHaveBeenCalled();
  });

  it('passes Back down when the newest answers not handled', () => {
    const screen = vi.fn();
    renderHook(() => useFocusNav({ onBack: screen }));
    renderHook(() => useFocusNav({ onBack: () => false }));

    key('Escape');

    expect(screen).toHaveBeenCalledTimes(1);
  });

  it('leaves Back unhandled when no one takes it', () => {
    renderHook(() => useFocusNav({ onBack: () => false }));
    renderHook(() => useFocusNav({ onBack: () => false }));
    const back = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });

    act(() => {
      window.dispatchEvent(back);
    });

    expect(back.defaultPrevented).toBe(false);
  });

  it('keeps the overlay first when the screen below changes its handler', () => {
    const overlay = vi.fn();
    const screen = renderHook(({ onBack }) => useFocusNav({ onBack }), {
      initialProps: { onBack: vi.fn() },
    });
    renderHook(() => useFocusNav({ onBack: overlay }));
    const later = vi.fn();
    screen.rerender({ onBack: later });

    key('Escape');

    expect(overlay).toHaveBeenCalledTimes(1);
    expect(later).not.toHaveBeenCalled();
  });

  it('gives Back to the screen again once the overlay is gone', () => {
    const screen = vi.fn();
    renderHook(() => useFocusNav({ onBack: screen }));
    const overlay = renderHook(() => useFocusNav({ onBack: vi.fn() }));
    overlay.unmount();

    key('Escape');

    expect(screen).toHaveBeenCalledTimes(1);
  });
});

describe('useFocusNav text-field handling', () => {
  it('leaves Backspace to a text field but lets Escape leave the screen', () => {
    const input = document.createElement('input');
    input.id = 'field';
    input.setAttribute('data-focus', '');
    input.getBoundingClientRect = () => rect(0, 0, 100, 100);
    document.body.appendChild(input);
    input.focus();
    const onBack = vi.fn();
    renderHook(() => useFocusNav({ onBack }));
    key('Backspace');
    expect(onBack).not.toHaveBeenCalled();
    key('Escape');
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});

describe('useFocusNav pointer environment', () => {
  it('hover does not change focus', () => {
    const { a, b } = grid2x2();
    a.focus();
    renderHook(() => useFocusNav({}));
    act(() => {
      b.dispatchEvent(new Event('pointerover', { bubbles: true }));
    });
    expect(document.activeElement?.id).toBe('a');
  });
});

function homeScreen() {
  const entry = createFocusEntry();
  const host = createInputTestHost();
  const view = host.renderHook((handlers) => useFocusNav(handlers), {
    initialProps: { onBack: () => undefined, resetKey: 'home' },
    wrapper: ({ children }: { children: ReactNode }) =>
      createElement(FocusEntryProvider, { value: entry }, children),
  });
  const settle = () => {
    host.clearPressGuard();
    entry.markFocusSettled();
  };
  return { view, settle, guarded: host.pressGuardActive, settled: entry.focusSettled };
}

describe('what a new screen resets', () => {
  it('is the press guard and where focus opens, on a view switch too', () => {
    const { view, settle, guarded, settled } = homeScreen();
    expect(guarded()).toBe(true);
    settle();

    view.rerender({ onBack: () => undefined, resetKey: 'search' });

    expect(guarded()).toBe(true);
    expect(settled()).toBe(false);
  });

  it('is left alone when the same screen draws again with fresh handlers', () => {
    const { view, settle, guarded, settled } = homeScreen();
    settle();

    view.rerender({ onBack: () => undefined, resetKey: 'home' });

    expect(guarded()).toBe(false);
    expect(settled()).toBe(true);
  });
});
