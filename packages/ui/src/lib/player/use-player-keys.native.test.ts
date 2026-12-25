// @vitest-environment jsdom

import { act, renderHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import type { HWEvent } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KitSettingsContext, useKitSettings } from '#ui/lib/kit-settings';
import { createMenuKeys } from '#ui/lib/keys/menu-keys';
import type { RemoteKey } from '#ui/lib/keys/remote-keys';

const rn = vi.hoisted(() => ({
  os: 'ios' as 'ios' | 'android' | 'tizen',
  isTV: true,
  remote: null as ((event: HWEvent) => void) | null,
  back: null as (() => boolean) | null,
  removeBack: vi.fn(),
  enableTVMenuKey: vi.fn(),
  disableTVMenuKey: vi.fn(),
}));

vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return rn.os;
    },
    get isTV() {
      return rn.isTV;
    },
  },
  BackHandler: {
    addEventListener: (_: string, handler: () => boolean) => {
      rn.back = handler;
      return { remove: rn.removeBack };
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

const routeRemoteKey = vi.hoisted(() => vi.fn());
vi.mock('#ui/components/organisms/player/lib/player-keys', () => ({ routeRemoteKey }));

const host = vi.hoisted(() => ({ onKey: null as ((key: RemoteKey) => void) | null }));
vi.mock('#ui/lib/focus/focus-remote.hook', () => ({
  useRemoteKeys: (handle: (key: RemoteKey) => void) => {
    host.onKey = handle;
  },
}));

import { usePlayerKeys } from './use-player-keys.hook';

const params = (tag: string) => ({ tag }) as never;

function press(eventType: string, eventKeyAction = 0) {
  act(() => {
    rn.remote?.({ eventType, eventKeyAction });
  });
}

const routed = (): RemoteKey[] => routeRemoteKey.mock.calls.map(([, key]) => key as RemoteKey);

beforeEach(() => {
  rn.os = 'ios';
  rn.isTV = true;
  rn.remote = null;
  host.onKey = null;
  rn.back = null;
  vi.clearAllMocks();
});

afterEach(() => {
  // The claim is counted at module scope, so a player left mounted leaks it.
  vi.restoreAllMocks();
});

describe('the remote’s vocabulary', () => {
  it('speaks both halves of the Siri remote as the same directions', () => {
    const { unmount } = renderHook(() => usePlayerKeys(params('a')));
    // The clickpad and the touch surface are two gesture recognisers.
    for (const event of ['up', 'down', 'left', 'right']) {
      press(event);
    }
    for (const event of ['swipeUp', 'swipeDown', 'swipeLeft', 'swipeRight']) {
      press(event);
    }
    expect(routed()).toEqual(['Up', 'Down', 'Left', 'Right', 'Up', 'Down', 'Left', 'Right']);
    unmount();
  });

  it('takes Menu and Back as the same intent', () => {
    const { unmount } = renderHook(() => usePlayerKeys(params('a')));
    // tvOS sends `menu` once it is claimed, Android TV `back`.
    press('menu');
    press('back');
    expect(routed()).toEqual(['Back', 'Back']);
    unmount();
  });

  it('maps the whole transport', () => {
    const { unmount } = renderHook(() => usePlayerKeys(params('a')));
    const transport: Array<[string, RemoteKey]> = [
      ['select', 'Enter'],
      ['playPause', 'PlayPause'],
      ['play', 'Play'],
      ['pause', 'Pause'],
      ['fastForward', 'FastForward'],
      ['rewind', 'Rewind'],
      ['stop', 'Stop'],
      ['nextTrack', 'Next'],
      ['previousTrack', 'Prev'],
    ];
    for (const [event] of transport) {
      press(event);
    }
    expect(routed()).toEqual(transport.map(([, key]) => key));
    unmount();
  });

  it('ignores everything the map does not name', () => {
    const { unmount } = renderHook(() => usePlayerKeys(params('a')));
    for (const event of ['focus', 'blur', 'pan', 'longSelect', 'longUp']) {
      press(event);
    }
    expect(routeRemoteKey).not.toHaveBeenCalled();
    unmount();
  });
});

describe('the key-up filter', () => {
  it('acts on a tvOS event even though it is stamped as a key up', () => {
    rn.os = 'ios';
    const { unmount } = renderHook(() => usePlayerKeys(params('a')));
    // tvOS sends one event per press, stamped `1`.
    press('playPause', 1);
    expect(routed()).toEqual(['PlayPause']);
    unmount();
  });

  it('drops the trailing half of an Android TV press', () => {
    rn.os = 'android';
    const { unmount } = renderHook(() => usePlayerKeys(params('a')));
    press('playPause', 0);
    press('playPause', 1);
    expect(routed()).toEqual(['PlayPause']);
    unmount();
  });
});

describe('the Android key host', () => {
  it('routes the d-pad in where useTVEventHandler never fires', () => {
    const { unmount } = renderHook(() => usePlayerKeys(params('a')));
    act(() => {
      for (const key of ['Up', 'Down', 'Left', 'Right', 'Enter'] as RemoteKey[]) {
        host.onKey?.(key);
      }
    });
    expect(routed()).toEqual(['Up', 'Down', 'Left', 'Right', 'Enter']);
    unmount();
  });

  it('counts one press once when both sources hear it', () => {
    rn.os = 'android';
    const { unmount } = renderHook(() => usePlayerKeys(params('a')));
    act(() => {
      rn.remote?.({ eventType: 'right', eventKeyAction: 0 });
      host.onKey?.('Right');
    });
    expect(routed()).toEqual(['Right']);
    unmount();
  });

  it('passes auto-repeat straight through, which is how a held d-pad seeks', () => {
    rn.os = 'android';
    const { unmount } = renderHook(() => usePlayerKeys(params('a')));
    act(() => {
      for (let i = 0; i < 4; i++) {
        host.onKey?.('Right');
      }
    });
    expect(routed()).toEqual(['Right', 'Right', 'Right', 'Right']);
    unmount();
  });

  it('hands the router the latest params, like the event handler does', () => {
    const { rerender, unmount } = renderHook(({ tag }) => usePlayerKeys(params(tag)), {
      initialProps: { tag: 'first' },
    });
    rerender({ tag: 'second' });
    act(() => host.onKey?.('Enter'));
    expect(routeRemoteKey).toHaveBeenCalledWith({ tag: 'second' }, 'Enter');
    unmount();
  });
});

describe('the Menu claim', () => {
  it('holds the key for as long as the player is on screen', () => {
    const { unmount } = renderHook(() => usePlayerKeys(params('a')));
    expect(rn.enableTVMenuKey).toHaveBeenCalledOnce();
    expect(rn.disableTVMenuKey).not.toHaveBeenCalled();
    unmount();
    expect(rn.disableTVMenuKey).toHaveBeenCalledOnce();
  });

  it('shares the counter with the screen underneath', () => {
    const menuKeys = createMenuKeys();
    function Wrapper({ children }: { children: ReactNode }) {
      const settings = useKitSettings();
      return createElement(
        KitSettingsContext.Provider,
        { value: { ...settings, menuKeys } },
        children,
      );
    }
    const screen = renderHook(() => usePlayerKeys(params('screen')), { wrapper: Wrapper });
    const player = renderHook(() => usePlayerKeys(params('player')), { wrapper: Wrapper });
    expect(rn.enableTVMenuKey).toHaveBeenCalledOnce();

    player.unmount();
    expect(rn.disableTVMenuKey).not.toHaveBeenCalled();

    screen.unmount();
    expect(rn.disableTVMenuKey).toHaveBeenCalledOnce();
  });

  it('claims once, however often the player re-renders', () => {
    const { rerender, unmount } = renderHook(({ tag }) => usePlayerKeys(params(tag)), {
      initialProps: { tag: 'a' },
    });
    rerender({ tag: 'b' });
    rerender({ tag: 'c' });
    expect(rn.enableTVMenuKey).toHaveBeenCalledOnce();
    unmount();
  });
});

describe('the Back button', () => {
  it('routes Android hardware Back into the player and swallows the press', () => {
    rn.os = 'android';
    const { unmount } = renderHook(() => usePlayerKeys(params('a')));
    // Back is never in Android's TV event stream.
    let consumed: boolean | undefined;
    act(() => {
      consumed = rn.back?.();
    });
    expect(consumed).toBe(true);
    expect(routeRemoteKey).toHaveBeenCalledWith({ tag: 'a' }, 'Back');
    unmount();
    expect(rn.removeBack).toHaveBeenCalledOnce();
  });

  it('routes Tizen’s hardware Back into the player and swallows the press', () => {
    rn.os = 'tizen';
    const { unmount } = renderHook(() => usePlayerKeys(params('a')));

    let consumed: boolean | undefined;
    act(() => {
      consumed = rn.back?.();
    });

    expect(consumed).toBe(true);
    expect(routeRemoteKey).toHaveBeenCalledWith({ tag: 'a' }, 'Back');
    unmount();
  });

  it('routes Tizen’s Back after the d-pad came through the TV event stream', () => {
    rn.os = 'tizen';
    const { unmount } = renderHook(() => usePlayerKeys(params('a')));

    press('down', 1);
    act(() => {
      rn.back?.();
    });

    expect(routed()).toEqual(['Down', 'Back']);
    unmount();
  });

  it('leaves the OS back button alone on tvOS, where Menu already carries Back', () => {
    const { unmount } = renderHook(() => usePlayerKeys(params('a')));
    // tvOS builds BackHandler on `menu`.
    expect(rn.back).toBeNull();
    press('menu');
    expect(routed()).toEqual(['Back']);
    unmount();
  });

  it('leaves it alone on an Android phone, where back belongs to the navigator', () => {
    rn.os = 'android';
    rn.isTV = false;
    const { unmount } = renderHook(() => usePlayerKeys(params('a')));
    expect(rn.back).toBeNull();
    unmount();
  });
});

describe('the params the router is handed', () => {
  it('are always the latest, without re-subscribing', () => {
    const { rerender, unmount } = renderHook(({ tag }) => usePlayerKeys(params(tag)), {
      initialProps: { tag: 'first' },
    });
    rerender({ tag: 'second' });
    press('select');
    expect(routeRemoteKey).toHaveBeenCalledWith({ tag: 'second' }, 'Enter');
    unmount();
  });
});

describe('on mainline React Native, where the remote surface does not exist', () => {
  it('mounts and unmounts without it', async () => {
    vi.resetModules();
    vi.doMock('react-native', () => ({
      Platform: { OS: 'android' },
      TVEventControl: undefined,
      useTVEventHandler: undefined,
    }));

    const { usePlayerKeys: usePhoneKeys } = await import('./use-player-keys.hook');
    const { unmount } = renderHook(() => usePhoneKeys(params('phone')));
    expect(() => unmount()).not.toThrow();

    vi.doUnmock('react-native');
    vi.resetModules();
  });
});
