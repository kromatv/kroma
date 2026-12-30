// @vitest-environment jsdom

import { act, type RenderHookOptions, renderHook as renderReactHook } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import type { HWEvent, NativeSyntheticEvent, TVKeyEvent } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

const rn = vi.hoisted(() => ({
  os: 'ios' as 'ios' | 'android',
  hasTvEvents: true,
  remote: null as ((event: HWEvent) => void) | null,
}));

vi.mock('react-native', () => ({
  Platform: {
    get OS() {
      return rn.os;
    },
  },
  get useTVEventHandler() {
    return rn.hasTvEvents
      ? (handler: (event: HWEvent) => void) => {
          rn.remote = handler;
        }
      : undefined;
  },
}));

interface RemoteConfig {
  subscribe: (handle: (direction: string) => void) => () => void;
}

const nav = vi.hoisted(() => ({ config: null as RemoteConfig | null }));

type Remote = typeof import('./focus-remote.hook');
type GateModule = typeof import('../input/input-gate');
type InputGate = ReturnType<GateModule['createInputGate']>;
let gateModule: GateModule;
let gateState: InputGate;
let focusContext: typeof import('./focus-services-context');
let focusState: import('./focus-services').FocusServices;
function renderHook<Result, Props>(
  callback: (props: Props) => Result,
  options?: RenderHookOptions<Props>,
) {
  return renderReactHook(callback, {
    ...options,
    wrapper: ({ children }: { children: ReactNode }) =>
      createElement(
        focusContext.FocusServicesProvider,
        { value: focusState },
        createElement(gateModule.InputGateProvider, { value: gateState }, children),
      ),
  });
}

// `IS_ANDROID` and the subscriptions are module state.
async function load(
  os: 'ios' | 'android' = 'ios',
  hasTvEvents = true,
): Promise<{ remote: Remote; gate: InputGate }> {
  rn.os = os;
  rn.hasTvEvents = hasTvEvents;
  rn.remote = null;
  nav.config = null;
  vi.resetModules();

  const remote: Remote = await import('./focus-remote.hook');
  gateModule = await import('../input/input-gate');
  const gate = gateModule.createInputGate();
  gateState = gate;
  focusContext = await import('./focus-services-context');
  const { createFocusServices } = await import('./focus-services');
  const { createInputSource } = await import('../input/input-source');
  focusState = createFocusServices(true, gate, createInputSource({ pointerFirst: true }));
  nav.config = focusState.remote;
  return { remote, gate };
}

function navigator(): { moves: string[]; stop: () => void } {
  const moves: string[] = [];
  if (!nav.config) {
    throw new Error('configureRemote never ran');
  }
  const stop = nav.config.subscribe((direction) => moves.push(direction));
  return { moves, stop };
}

function press(eventType: string, eventKeyAction = 0) {
  act(() => {
    rn.remote?.({ eventType, eventKeyAction });
  });
}

function keyUp(
  props: { onKeyUp?: (e: NativeSyntheticEvent<TVKeyEvent>) => void },
  over: Partial<TVKeyEvent>,
) {
  act(() => {
    props.onKeyUp?.({
      nativeEvent: { code: '', key: '', ...over },
    } as NativeSyntheticEvent<TVKeyEvent>);
  });
}

function keyDown(
  props: { onKeyDown?: (e: NativeSyntheticEvent<TVKeyEvent>) => void },
  over: Partial<TVKeyEvent>,
) {
  act(() => {
    props.onKeyDown?.({
      nativeEvent: { code: '', key: '', altKey: false, ctrlKey: false, metaKey: false, ...over },
    } as NativeSyntheticEvent<TVKeyEvent>);
  });
}

describe('the navigator subscription', () => {
  it('holds every subscriber at once, so a stacking screen cannot go dead', async () => {
    const { remote } = await load();
    const first = navigator();
    const second = navigator();
    // React mounts the new screen before it unmounts the old one.
    first.stop();

    renderHook(() => remote.useRemoteBridge());
    press('up');
    expect(second.moves).toEqual(['up']);
  });

  it('stops posting to a subscriber that has gone', async () => {
    const { remote } = await load();
    const only = navigator();
    only.stop();
    renderHook(() => remote.useRemoteBridge());
    press('up');
    expect(only.moves).toEqual([]);
  });
});

describe('the TV remote', () => {
  it('speaks both halves of the Siri remote', async () => {
    const { remote } = await load();
    const nav1 = navigator();
    renderHook(() => remote.useRemoteBridge());

    // The clickpad and the touch surface are two gesture recognisers.
    for (const event of ['up', 'down', 'left', 'right']) {
      press(event);
    }
    for (const event of ['swipeUp', 'swipeDown', 'swipeLeft', 'swipeRight']) {
      press(event);
    }

    expect(nav1.moves).toEqual(['up', 'down', 'left', 'right', 'up', 'down', 'left', 'right']);
  });

  it('takes over from the pointer at its first key', async () => {
    const { remote } = await load();
    renderHook(() => remote.useRemoteBridge());
    const { pointerDriving } = focusState.source;

    expect(pointerDriving()).toBe(true);

    press('right');

    expect(pointerDriving()).toBe(false);
  });

  it('turns a tvOS Select into a whole press, since it arrives once OK is back up', async () => {
    const { remote } = await load();
    const nav1 = navigator();
    renderHook(() => remote.useRemoteBridge());
    press('select', 1);
    expect(nav1.moves).toEqual(['enter', 'release']);
  });

  it('turns the two halves of an Android Select into a press and a release', async () => {
    const { remote } = await load('android');
    const nav1 = navigator();
    renderHook(() => remote.useRemoteBridge());
    press('select', 0);
    press('select', 1);
    expect(nav1.moves).toEqual(['enter', 'release']);
  });

  it('turns a held Select into a hold, and its end into a release', async () => {
    const { remote } = await load();
    const nav1 = navigator();
    renderHook(() => remote.useRemoteBridge());
    press('longSelect', 0);
    press('longSelect', 1);
    expect(nav1.moves).toEqual(['hold', 'release']);
  });

  it('repeats a held direction until the hold ends', async () => {
    const { remote } = await load();
    const nav1 = navigator();
    renderHook(() => remote.useRemoteBridge());
    vi.useFakeTimers();

    press('longDown', 0);
    act(() => {
      vi.advanceTimersByTime(450);
    });
    press('longDown', 1);
    act(() => {
      vi.advanceTimersByTime(450);
    });

    expect(nav1.moves).toEqual(['down', 'down', 'down', 'down']);
  });

  it('stops repeating when any other remote event arrives', async () => {
    const { remote } = await load();
    const nav1 = navigator();
    renderHook(() => remote.useRemoteBridge());
    vi.useFakeTimers();

    press('longRight', 0);
    press('select', 1);
    act(() => {
      vi.advanceTimersByTime(450);
    });

    expect(nav1.moves).toEqual(['right', 'enter', 'release']);
  });

  it('stops repeating once something full-screen takes the remote', async () => {
    const { remote, gate } = await load();
    const nav1 = navigator();
    renderHook(() => remote.useRemoteBridge());
    vi.useFakeTimers();

    press('longDown', 0);
    const release = gate.holdInput();
    vi.advanceTimersByTime(150);
    release();
    vi.advanceTimersByTime(450);

    expect(nav1.moves).toEqual(['down']);
  });

  it('ignores a button the navigator has no direction for', async () => {
    const { remote } = await load();
    const nav1 = navigator();
    renderHook(() => remote.useRemoteBridge());
    for (const event of ['menu', 'playPause', 'longPlayPause']) {
      press(event);
    }
    expect(nav1.moves).toEqual([]);
  });

  it('acts on a tvOS event stamped as a key up', async () => {
    const { remote } = await load('ios');
    const nav1 = navigator();
    renderHook(() => remote.useRemoteBridge());
    // tvOS sends one event per press, stamped `1`.
    press('up', 1);
    expect(nav1.moves).toEqual(['up']);
  });

  it('drops the trailing half of an Android press', async () => {
    const { remote } = await load('android');
    const nav1 = navigator();
    renderHook(() => remote.useRemoteBridge());
    press('up', 0);
    press('up', 1);
    expect(nav1.moves).toEqual(['up']);
  });

  it('goes inert while something full-screen owns the remote', async () => {
    const { remote, gate } = await load();
    const nav1 = navigator();
    renderHook(() => remote.useRemoteBridge());
    const release = gate.holdInput();

    press('up');
    expect(nav1.moves).toEqual([]);

    release();
    press('up');
    expect(nav1.moves).toEqual(['up']);
  });

  it('mounts without a remote at all on mainline React Native', async () => {
    const { remote } = await load('android', false);
    expect(() => renderHook(() => remote.useRemoteBridge())).not.toThrow();
  });
});

describe('the Android key host', () => {
  it('gives the focus root nothing to spread off Android', async () => {
    const { remote } = await load('ios');
    const { result } = renderHook(() => remote.useRemoteHostProps());
    expect(result.current).toEqual({});
  });

  it('routes the arrow keys the renderer actually sends', async () => {
    const { remote } = await load('android');
    const nav1 = navigator();
    const { result } = renderHook(() => remote.useRemoteHostProps());

    for (const code of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter']) {
      keyDown(result.current, { code });
    }
    expect(nav1.moves).toEqual(['up', 'down', 'left', 'right', 'enter']);
  });

  it('releases the press when OK comes back up', async () => {
    const { remote } = await load('android');
    const nav1 = navigator();
    const { result } = renderHook(() => remote.useRemoteHostProps());

    keyDown(result.current, { code: 'Enter' });
    act(() => {
      result.current.onKeyUp?.({
        nativeEvent: { code: 'Enter', key: 'Enter' },
      } as NativeSyntheticEvent<TVKeyEvent>);
    });

    expect(nav1.moves).toEqual(['enter', 'release']);
  });

  it('swallows the auto-repeat of a held OK, so a hold cannot fire what it opens', async () => {
    const { remote } = await load('android');
    const nav1 = navigator();
    const { result } = renderHook(() => remote.useRemoteHostProps());

    keyDown(result.current, { code: 'Enter' });
    for (let i = 0; i < 12; i++) {
      keyDown(result.current, { code: 'Enter' });
    }
    keyUp(result.current, { code: 'Enter' });

    expect(nav1.moves).toEqual(['enter', 'release']);
  });

  it('swallows the repeat even when it lands on the screen the hold opened', async () => {
    const { remote } = await load('android');
    const nav1 = navigator();
    const opener = renderHook(() => remote.useRemoteHostProps());
    const opened = renderHook(() => remote.useRemoteHostProps());

    keyDown(opener.result.current, { code: 'Enter' });
    keyDown(opened.result.current, { code: 'Enter' });
    keyUp(opened.result.current, { code: 'Enter' });

    expect(nav1.moves).toEqual(['enter', 'release']);
  });

  it('takes the next OK as a new press once the held one came back up', async () => {
    const { remote } = await load('android');
    const nav1 = navigator();
    const { result } = renderHook(() => remote.useRemoteHostProps());

    keyDown(result.current, { code: 'Enter' });
    keyUp(result.current, { code: 'Enter' });
    keyDown(result.current, { code: 'Enter' });

    expect(nav1.moves).toEqual(['enter', 'release', 'enter']);
  });

  it('stops counting a hold whose release never arrived', async () => {
    vi.useFakeTimers();
    const { remote } = await load('android');
    const nav1 = navigator();
    const { result } = renderHook(() => remote.useRemoteHostProps());

    keyDown(result.current, { code: 'Enter' });
    vi.advanceTimersByTime(2500);
    keyDown(result.current, { code: 'Enter' });

    expect(nav1.moves).toEqual(['enter', 'enter']);
  });

  it('passes auto-repeat straight through, which is how a long rail scrolls', async () => {
    const { remote } = await load('android');
    const nav1 = navigator();
    const { result } = renderHook(() => remote.useRemoteHostProps());
    for (let i = 0; i < 4; i++) {
      keyDown(result.current, { code: 'ArrowRight' });
    }
    expect(nav1.moves).toHaveLength(4);
  });

  it('is inert while something full-screen owns the remote', async () => {
    const { remote, gate } = await load('android');
    const nav1 = navigator();
    const { result } = renderHook(() => remote.useRemoteHostProps());
    gate.holdInput();
    keyDown(result.current, { code: 'ArrowUp' });
    expect(nav1.moves).toEqual([]);
  });
});

describe('the player’s d-pad subscribers', () => {
  it('hears the same key host the navigator does, so the player works on Android', async () => {
    const { remote } = await load('android');
    const nav1 = navigator();
    const keys: string[] = [];
    renderHook(() => remote.useRemoteKeys((key) => keys.push(key)));
    const { result } = renderHook(() => remote.useRemoteHostProps());

    for (const code of ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Enter']) {
      keyDown(result.current, { code });
    }
    expect(keys).toEqual(['Up', 'Down', 'Left', 'Right', 'Enter']);
    expect(nav1.moves).toEqual(['up', 'down', 'left', 'right', 'enter']);
  });

  it('stays quiet on a key the player has no d-pad word for', async () => {
    const { remote } = await load('android');
    const keys: string[] = [];
    renderHook(() => remote.useRemoteKeys((key) => keys.push(key)));
    const { result } = renderHook(() => remote.useRemoteHostProps());
    keyDown(result.current, { code: 'KeyA', key: 'a' });
    expect(keys).toEqual([]);
  });

  it('drops the subscriber on unmount', async () => {
    const { remote } = await load('android');
    const keys: string[] = [];
    const { unmount } = renderHook(() => remote.useRemoteKeys((key) => keys.push(key)));
    const { result } = renderHook(() => remote.useRemoteHostProps());
    unmount();
    keyDown(result.current, { code: 'Enter' });
    expect(keys).toEqual([]);
  });
});

describe('typing on a hardware keyboard', () => {
  it('delivers letters to whoever is collecting text', async () => {
    const { remote } = await load('android');
    const typed: string[] = [];
    renderHook(() => remote.useHardwareKeys((key) => typed.push(key)));
    const { result } = renderHook(() => remote.useRemoteHostProps());

    for (const key of ['k', 'r', 'o']) {
      keyDown(result.current, { code: `Key${key}`, key });
    }
    expect(typed).toEqual(['k', 'r', 'o']);
  });

  it('delivers Backspace, which is an edit rather than a character', async () => {
    const { remote } = await load('android');
    const typed: string[] = [];
    renderHook(() => remote.useHardwareKeys((key) => typed.push(key)));
    const { result } = renderHook(() => remote.useRemoteHostProps());
    keyDown(result.current, { code: 'Backspace', key: 'Backspace' });
    expect(typed).toEqual(['Backspace']);
  });

  it('delivers what the keyboard of a computer types, and moves nothing', async () => {
    const { remote } = await load();
    const moved = navigator();
    const typed: string[] = [];
    renderHook(() => remote.useHardwareKeys((key) => typed.push(key)));
    renderHook(() => remote.useRemoteBridge());

    for (const key of ['é', ' ', 'Backspace']) {
      act(() => rn.remote?.({ eventType: 'keyPress', key }));
    }

    expect(typed).toEqual(['é', ' ', 'Backspace']);
    expect(moved.moves).toEqual([]);
  });

  it('gives the Enter after what was typed to whoever collects it, until an arrow', async () => {
    const { remote } = await load();
    const moved = navigator();
    const typed: string[] = [];
    renderHook(() => remote.useHardwareKeys((key) => typed.push(key)));
    renderHook(() => remote.useRemoteBridge());

    act(() => rn.remote?.({ eventType: 'keyPress', key: 'k' }));
    press('select');
    act(() => rn.remote?.({ eventType: 'keyPress', key: 'o' }));
    press('down');
    press('select');

    expect(typed).toEqual(['k', 'Enter', 'o']);
    expect(moved.moves).toEqual(['release', 'down', 'enter', 'release']);
  });

  it('types nothing for a button of the remote, or for a key with no name', async () => {
    const { remote } = await load();
    const typed: string[] = [];
    renderHook(() => remote.useHardwareKeys((key) => typed.push(key)));
    renderHook(() => remote.useRemoteBridge());

    act(() => rn.remote?.({ eventType: 'playPause', key: 'p' }));
    act(() => rn.remote?.({ eventType: 'keyPress' }));

    expect(typed).toEqual([]);
  });

  it('never sees a direction, because a direction is spent on the navigator', async () => {
    const { remote } = await load('android');
    const typed: string[] = [];
    renderHook(() => remote.useHardwareKeys((key) => typed.push(key)));
    const { result } = renderHook(() => remote.useRemoteHostProps());
    for (const code of ['ArrowUp', 'Enter']) {
      keyDown(result.current, { code, key: code });
    }
    expect(typed).toEqual([]);
  });

  it('ignores a modified key and a bare modifier', async () => {
    const { remote } = await load('android');
    const typed: string[] = [];
    renderHook(() => remote.useHardwareKeys((key) => typed.push(key)));
    const { result } = renderHook(() => remote.useRemoteHostProps());

    keyDown(result.current, { code: 'KeyA', key: 'a', metaKey: true });
    keyDown(result.current, { code: 'KeyA', key: 'a', ctrlKey: true });
    keyDown(result.current, { code: 'KeyA', key: 'a', altKey: true });
    keyDown(result.current, { code: 'ShiftLeft', key: 'Shift' });
    expect(typed).toEqual([]);
  });

  it('always calls the LATEST handler, without re-subscribing', async () => {
    const { remote } = await load('android');
    const first: string[] = [];
    const second: string[] = [];
    const { rerender } = renderHook(({ sink }) => remote.useHardwareKeys((k) => sink.push(k)), {
      initialProps: { sink: first },
    });
    const { result } = renderHook(() => remote.useRemoteHostProps());

    rerender({ sink: second });
    keyDown(result.current, { code: 'KeyZ', key: 'z' });
    expect(first).toEqual([]);
    expect(second).toEqual(['z']);
  });

  it('stops collecting once the keyboard is gone', async () => {
    const { remote } = await load('android');
    const typed: string[] = [];
    const { unmount } = renderHook(() => remote.useHardwareKeys((key) => typed.push(key)));
    const { result } = renderHook(() => remote.useRemoteHostProps());

    unmount();
    keyDown(result.current, { code: 'KeyZ', key: 'z' });
    expect(typed).toEqual([]);
  });

  it('holds every collector at once, like the navigator subscriptions', async () => {
    const { remote } = await load('android');
    const a: string[] = [];
    const b: string[] = [];
    const first = renderHook(() => remote.useHardwareKeys((key) => a.push(key)));
    renderHook(() => remote.useHardwareKeys((key) => b.push(key)));
    const { result } = renderHook(() => remote.useRemoteHostProps());

    first.unmount();
    keyDown(result.current, { code: 'KeyZ', key: 'z' });
    expect(a).toEqual([]);
    expect(b).toEqual(['z']);
  });
});

describe('one physical press', () => {
  it('moves the ring once when both transports carry it', async () => {
    const { remote } = await load('android');
    const ring = navigator();
    renderHook(() => remote.useRemoteBridge());
    const host = renderHook(() => remote.useRemoteHostProps());
    press('right');
    keyDown(host.result.current, { code: 'ArrowRight' });
    expect(ring.moves).toEqual(['right']);
  });

  it('moves the ring once when a nested scope draws a second key host', async () => {
    const { remote } = await load('android');
    const ring = navigator();

    const screen = renderHook(() => remote.useRemoteHostProps());
    const nested = renderHook(() => remote.useRemoteHostProps(false));

    keyDown(screen.result.current, { code: 'ArrowRight' });
    keyDown(nested.result.current, { code: 'ArrowRight' });

    expect(ring.moves).toEqual(['right']);
    expect(nested.result.current).toEqual({});
  });
});
