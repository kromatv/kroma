// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { RemoteKey } from '#ui/lib/keys/remote-keys';
import { useChromeReveal } from './use-chrome-reveal.hook';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function away(film: { playing: boolean }) {
  const { result, rerender } = renderHook(useChromeReveal, {
    initialProps: { ...film, overlay: null },
  });
  act(() => result.current.hide());
  return {
    shown: () => result.current.revealed,
    starts: () => rerender({ playing: true, overlay: null }),
    stops: () => rerender({ playing: false, overlay: null }),
    press: (key: RemoteKey) => {
      act(() => result.current.echoKey(key));
    },
  };
}

describe('a chrome that is away', () => {
  it('comes back when the film starts or stops on its own', () => {
    const chrome = away({ playing: false });

    chrome.starts();

    expect(chrome.shown()).toBe(true);
  });

  it('stays away through the one change its own key made, and no longer', () => {
    const chrome = away({ playing: true });
    chrome.press('PlayPause');
    chrome.stops();
    const afterKey = chrome.shown();

    chrome.starts();

    expect(afterKey).toBe(false);
    expect(chrome.shown()).toBe(true);
  });

  it.each(['Next', 'Stop'] as const)('comes back for %s, which changes what plays', (key) => {
    const chrome = away({ playing: true });

    chrome.press(key);

    expect(chrome.shown()).toBe(true);
  });

  it.each(['Rewind', 'FastForward', 'Prev'] as const)('stays away for %s', (key) => {
    const chrome = away({ playing: true });

    chrome.press(key);

    expect(chrome.shown()).toBe(false);
  });
});
