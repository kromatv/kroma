// @vitest-environment jsdom

import { act, cleanup } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import type { HWEvent } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KitSettingsContext, useKitSettings } from '#ui/lib/kit-settings';
import { createMenuKeys } from '#ui/lib/keys/menu-keys';
import { createInputTestHost } from '#ui/testing-input';

const rn = vi.hoisted(() => ({
  remote: null as ((event: HWEvent) => void) | null,
  back: [] as Array<() => boolean>,
  enableTVMenuKey: vi.fn(),
  disableTVMenuKey: vi.fn(),
  os: 'ios' as 'ios' | 'android' | 'tizen' | 'webos',
  isTV: true,
}));

vi.mock('react-native', () => ({
  BackHandler: {
    addEventListener: (_event: string, handler: () => boolean) => {
      rn.back.push(handler);
      return {
        remove: () => {
          rn.back = rn.back.filter((h) => h !== handler);
        },
      };
    },
  },
  Platform: {
    get OS() {
      return rn.os;
    },
    get isTV() {
      return rn.isTV;
    },
  },
  TVEventControl: {
    enableTVMenuKey: rn.enableTVMenuKey,
    disableTVMenuKey: rn.disableTVMenuKey,
  },
  useTVEventHandler: (handler: (event: HWEvent) => void) => {
    rn.remote = handler;
  },
}));

import { createFocusEntry, FocusEntryProvider } from './focus-entry';
import { useFocusNav } from './focus-nav.hook';

const { clearInputHolds, clearPressGuard, holdInput, pressGuardActive, renderHook } =
  createInputTestHost();

function pressBack(): boolean {
  let consumed = false;
  act(() => {
    consumed = rn.back.map((handler) => handler()).some(Boolean);
  });
  return consumed;
}

function remote(eventType: string, eventKeyAction = 1) {
  act(() => {
    rn.remote?.({ eventType, eventKeyAction });
  });
}

beforeEach(() => {
  rn.remote = null;
  rn.back = [];
  rn.os = 'ios';
  rn.isTV = true;
  clearInputHolds();
  clearPressGuard();
  vi.clearAllMocks();
});

afterEach(() => {
  // The claim is counted at module scope, so a screen left mounted leaks it.
  cleanup();
});

describe('the Menu key claim', () => {
  it('claims the key while a Back handler is mounted, and hands it back after', () => {
    const { unmount } = renderHook(() => useFocusNav({ onBack: vi.fn() }));
    expect(rn.enableTVMenuKey).toHaveBeenCalledOnce();
    expect(rn.disableTVMenuKey).not.toHaveBeenCalled();

    unmount();
    expect(rn.disableTVMenuKey).toHaveBeenCalledOnce();
  });

  it('does not claim anything for a screen with no Back handler', () => {
    renderHook(() => useFocusNav({ onPlayPause: vi.fn() }));
    expect(rn.enableTVMenuKey).not.toHaveBeenCalled();
    expect(rn.back).toHaveLength(0);
  });

  it('COUNTS claimants, so the inner one cannot hand back the outer one’s key', () => {
    const menuKeys = createMenuKeys();
    function Wrapper({ children }: { children: ReactNode }) {
      const settings = useKitSettings();
      return createElement(
        KitSettingsContext.Provider,
        { value: { ...settings, menuKeys } },
        children,
      );
    }
    const screen = renderHook(() => useFocusNav({ onBack: vi.fn() }), { wrapper: Wrapper });
    const player = renderHook(() => useFocusNav({ onBack: vi.fn() }), { wrapper: Wrapper });
    expect(rn.enableTVMenuKey).toHaveBeenCalledOnce();

    player.unmount();
    expect(rn.disableTVMenuKey).not.toHaveBeenCalled();

    screen.unmount();
    expect(rn.disableTVMenuKey).toHaveBeenCalledOnce();
  });
});

describe('the hardware Back button', () => {
  // Only Android TV routes Back through BackHandler.
  beforeEach(() => {
    rn.os = 'android';
  });

  it('runs the screen’s handler and consumes the press', () => {
    const onBack = vi.fn();
    renderHook(() => useFocusNav({ onBack }));
    expect(pressBack()).toBe(true);
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('lets the press through when the screen returns false', () => {
    renderHook(() => useFocusNav({ onBack: () => false }));
    expect(pressBack()).toBe(false);
  });

  it('swallows Back while an overlay holds the remote', () => {
    const onBack = vi.fn();
    renderHook(() => useFocusNav({ onBack }));
    holdInput();
    expect(pressBack()).toBe(true);
    expect(onBack).not.toHaveBeenCalled();
  });

  it('stops listening once the screen is gone', () => {
    const { unmount } = renderHook(() => useFocusNav({ onBack: vi.fn() }));
    expect(rn.back).toHaveLength(1);
    unmount();
    expect(rn.back).toHaveLength(0);
  });
});

describe('Back on tvOS, where BackHandler is the Menu event wearing a hat', () => {
  it('never subscribes, so one Menu press is not routed twice', () => {
    // tvOS builds BackHandler on `menu`, which BACK_EVENTS maps already.
    renderHook(() => useFocusNav({ onBack: vi.fn() }));
    expect(rn.back).toHaveLength(0);
  });

  it('still claims the Menu key, which the subscription guard must not skip', () => {
    const { unmount } = renderHook(() => useFocusNav({ onBack: vi.fn() }));
    expect(rn.enableTVMenuKey).toHaveBeenCalled();
    unmount();
    expect(rn.disableTVMenuKey).toHaveBeenCalled();
  });

  it('routes Menu through the remote stream exactly once', () => {
    const onBack = vi.fn();
    renderHook(() => useFocusNav({ onBack }));
    act(() => rn.remote?.({ eventType: 'menu' }));
    expect(onBack).toHaveBeenCalledOnce();
  });
});

describe('Back on Tizen, whose host emits hardwareBackPress', () => {
  it('runs the screen’s handler from BackHandler', () => {
    rn.os = 'tizen';
    const onBack = vi.fn();
    renderHook(() => useFocusNav({ onBack }));

    expect(pressBack()).toBe(true);
    expect(onBack).toHaveBeenCalledOnce();
  });
});

describe('Back on webOS, whose host emits hardwareBackPress', () => {
  it('runs the handler of the screen from BackHandler', () => {
    rn.os = 'webos';
    const onBack = vi.fn();
    renderHook(() => useFocusNav({ onBack }));

    expect(pressBack()).toBe(true);
    expect(onBack).toHaveBeenCalledOnce();
  });
});

describe('Back on an Android phone', () => {
  it('keeps the hardware button, which is not a television-only path', () => {
    rn.os = 'android';
    rn.isTV = false;
    const onBack = vi.fn();
    renderHook(() => useFocusNav({ onBack }));
    expect(pressBack()).toBe(true);
    expect(onBack).toHaveBeenCalledOnce();
  });
});

describe('remote events', () => {
  it('treats both Menu and Back as the same intent', () => {
    const onBack = vi.fn();
    renderHook(() => useFocusNav({ onBack }));
    // tvOS sends `menu`, Android TV `back`.
    remote('menu');
    remote('back');
    expect(onBack).toHaveBeenCalledTimes(2);
  });

  it('bridges all three spellings of the transport key', () => {
    const onPlayPause = vi.fn();
    renderHook(() => useFocusNav({ onPlayPause }));
    for (const event of ['playPause', 'play', 'pause']) {
      remote(event);
    }
    expect(onPlayPause).toHaveBeenCalledTimes(3);
  });

  it('ignores a direction, which belongs to the OS focus engine', () => {
    const onBack = vi.fn();
    const onPlayPause = vi.fn();
    renderHook(() => useFocusNav({ onBack, onPlayPause }));
    for (const event of ['up', 'down', 'left', 'right', 'select']) {
      remote(event);
    }
    expect(onBack).not.toHaveBeenCalled();
    expect(onPlayPause).not.toHaveBeenCalled();
  });

  it('is inert while an overlay holds the remote', () => {
    const onBack = vi.fn();
    renderHook(() => useFocusNav({ onBack }));
    holdInput();
    remote('menu');
    expect(onBack).not.toHaveBeenCalled();
  });
});

describe('the key-up filter, which is not the same on the two platforms', () => {
  it('acts on a tvOS event even though it is stamped as a key up', () => {
    rn.os = 'ios';
    const onBack = vi.fn();
    renderHook(() => useFocusNav({ onBack }));
    // tvOS sends one event per press, stamped `1`.
    remote('menu', 1);
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('drops the trailing half of an Android TV press', () => {
    rn.os = 'android';
    const onBack = vi.fn();
    renderHook(() => useFocusNav({ onBack }));
    // Android sends down (0) and up (1).
    remote('menu', 0);
    remote('menu', 1);
    expect(onBack).toHaveBeenCalledOnce();
  });
});

describe('what a new screen resets', () => {
  let entry: ReturnType<typeof createFocusEntry>;
  beforeEach(() => {
    entry = createFocusEntry();
  });
  function Wrapper({ children }: { children: ReactNode }) {
    return createElement(FocusEntryProvider, { value: entry }, children);
  }

  it('arms the press guard on mount', () => {
    renderHook(() => useFocusNav({}), { wrapper: Wrapper });
    expect(pressGuardActive()).toBe(true);
  });

  it('lets a new screen decide where focus opens again', () => {
    entry.markFocusSettled();
    renderHook(() => useFocusNav({}), { wrapper: Wrapper });
    expect(entry.focusSettled()).toBe(false);
  });

  it('re-runs both on a view switch, without remounting', () => {
    const { rerender } = renderHook(({ resetKey }) => useFocusNav({ resetKey }), {
      initialProps: { resetKey: 'home' },
      wrapper: Wrapper,
    });
    clearPressGuard();
    entry.markFocusSettled();

    rerender({ resetKey: 'search' });
    expect(pressGuardActive()).toBe(true);
    expect(entry.focusSettled()).toBe(false);
  });

  it('does not re-run when the handlers merely change identity', () => {
    const { rerender } = renderHook(({ onBack }) => useFocusNav({ onBack, resetKey: 'home' }), {
      initialProps: { onBack: vi.fn() },
    });
    clearPressGuard();
    rerender({ onBack: vi.fn() });
    expect(pressGuardActive()).toBe(false);
  });
});

describe('on a phone, where the TV remote surface does not exist', () => {
  it('degrades to the hardware Back button alone', async () => {
    vi.resetModules();
    // React Native itself has neither `useTVEventHandler` nor `TVEventControl`.
    vi.doMock('react-native', () => ({
      BackHandler: {
        addEventListener: (_event: string, handler: () => boolean) => {
          rn.back.push(handler);
          return { remove: () => {} };
        },
      },
      Platform: { OS: 'android' },
      TVEventControl: undefined,
      useTVEventHandler: undefined,
    }));

    const { useFocusNav: usePhoneNav } = await import('./focus-nav.hook');
    const onBack = vi.fn();
    expect(() => renderHook(() => usePhoneNav({ onBack }))).not.toThrow();
    expect(pressBack()).toBe(true);
    expect(onBack).toHaveBeenCalledOnce();

    vi.doUnmock('react-native');
    vi.resetModules();
  });
});
