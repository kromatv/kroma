// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, type Mock, vi } from 'vitest';
import type { PanelHandle } from '#ui/components/organisms/player/lib/nav';
import type { PlayerController } from '#ui/components/organisms/player/types';
import { WEB_FLAGS } from '#ui/components/organisms/player/types';
import { usePlayerKeys } from './use-player-keys.hook';
import type { PlayerNav } from '#ui/components/organisms/player/hooks/use-player-nav.hook';
import type { SeekPress } from '#ui/components/organisms/player/hooks/use-seek-nudge.hook';

function makeController(): PlayerController {
  return {
    cur: 0,
    dur: 0,
    bufEnd: 0,
    seekPreview: null,
    playing: false,
    waiting: false,
    ready: true,
    error: null,
    endedNonce: 0,
    surface: 'video',
    togglePlay: vi.fn(),
    seekTo: vi.fn(),
    skip: vi.fn(),
    scrubPreview: vi.fn(),
    scrubCommit: vi.fn(),
    volume: 1,
    muted: false,
    setVolume: vi.fn(),
    toggleMute: vi.fn(),
    rate: 1,
    setRate: vi.fn(),
    audioTracks: [],
    audioIndex: 0,
    setAudio: vi.fn(),
    subtitles: [],
    subtitleIndex: null,
    setSubtitle: vi.fn(),
    qualities: [],
    qualityId: 'auto',
    setQuality: vi.fn(),
    audioFilter: 'off',
    setAudioFilter: vi.fn(),
    audioFilterSupported: false,
    pipActive: false,
    togglePip: vi.fn(),
    fullscreen: false,
    toggleFullscreen: vi.fn(),
    getStats: vi.fn(() => ({})),
  };
}

function makeNav(): PlayerNav {
  return {
    revealed: true,
    overlay: null,
    controls: [],
    spot: null,
    handleKey: vi.fn(),
    chromeKey: vi.fn(() => false),
    poke: vi.fn(),
    rearmHide: vi.fn(),
    openOverlay: vi.fn(),
    closeOverlay: vi.fn(),
    activate: vi.fn(),
    focus: vi.fn(),
    blur: vi.fn(),
    exit: vi.fn(),
  };
}

interface Params {
  nav: PlayerNav;
  controller: PlayerController;
  flags: typeof WEB_FLAGS;
  panelRef: { current: PanelHandle | null };
  locked: boolean;
  seekNudge: Mock<(dir: -1 | 1, press: SeekPress) => void>;
  setVolume: Mock<(level: number) => void>;
  credits?: { active: boolean; onBack: () => void };
}

const TV_BROWSER_FLAGS = { ...WEB_FLAGS, pointer: false, arrowSeek: false };

const pressKey = (init: KeyboardEventInit) => {
  let notPrevented = true;
  act(() => {
    notPrevented = window.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }),
    );
  });
  return notPrevented;
};

const pressKeyCode = (keyCode: number) => {
  const event = new KeyboardEvent('keydown', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'key', { value: undefined });
  Object.defineProperty(event, 'keyCode', { value: keyCode });
  act(() => {
    window.dispatchEvent(event);
  });
};

function setup(over: Partial<Params> = {}) {
  const params: Params = {
    nav: makeNav(),
    controller: makeController(),
    flags: WEB_FLAGS,
    panelRef: { current: null },
    locked: false,
    seekNudge: vi.fn<(dir: -1 | 1, press: SeekPress) => void>(),
    setVolume: vi.fn<(level: number) => void>(),
    ...over,
  };
  const view = renderHook(() => usePlayerKeys(params));
  return { ...view, params, press: pressKey };
}

const undo: (() => void)[] = [];

function pressOn(target: EventTarget, init: KeyboardEventInit): void {
  act(() => {
    target.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }),
    );
  });
}

function heard(target: EventTarget): KeyboardEvent[] {
  const events: KeyboardEvent[] = [];
  const listener = (event: Event) => events.push(event as KeyboardEvent);
  target.addEventListener('keydown', listener);
  undo.push(() => target.removeEventListener('keydown', listener));
  return events;
}

afterEach(() => {
  for (const step of undo.splice(0)) {
    step();
  }
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('usePlayerKeys letter/space transport shortcuts', () => {
  it('Space and "k" toggle play (and preventDefault the event)', () => {
    const { params, press } = setup();
    const prevented = press({ key: ' ', code: 'Space' });
    expect(params.controller.togglePlay).toHaveBeenCalledTimes(1);
    expect(params.nav.poke).toHaveBeenCalled();
    expect(prevented).toBe(false);
    press({ key: 'k' });
    expect(params.controller.togglePlay).toHaveBeenCalledTimes(2);
  });

  it('"f" toggles fullscreen only when the fullscreen flag is on', () => {
    const on = setup({
      flags: { volume: true, pip: true, fullscreen: true, pointer: true, arrowSeek: true },
    });
    on.press({ key: 'f' });
    expect(on.params.controller.toggleFullscreen).toHaveBeenCalledTimes(1);

    const off = setup({
      flags: { volume: true, pip: true, fullscreen: false, pointer: true, arrowSeek: true },
    });
    off.press({ key: 'f' });
    expect(off.params.controller.toggleFullscreen).not.toHaveBeenCalled();
  });

  it('leaves "m" alone where the shell has no volume of its own', () => {
    const { params, press } = setup({
      flags: { volume: false, pip: true, fullscreen: true, pointer: true, arrowSeek: true },
    });

    press({ key: 'm' });

    expect(params.controller.toggleMute).not.toHaveBeenCalled();
    expect(params.nav.poke).not.toHaveBeenCalled();
  });

  it('"m" mutes (volume flag), "j"/"l" nudge the seek back and forward', () => {
    const { params, press } = setup();
    press({ key: 'm' });
    expect(params.controller.toggleMute).toHaveBeenCalledTimes(1);
    press({ key: 'j' });
    expect(params.seekNudge).toHaveBeenCalledWith(-1, 'tap');
    press({ key: 'l' });
    expect(params.seekNudge).toHaveBeenCalledWith(1, 'tap');
    expect(params.controller.skip).not.toHaveBeenCalled();
  });
});

describe('usePlayerKeys leaves the walk to the navigator', () => {
  it('lets an arrow through untouched on a browser TV shell', () => {
    const { params, press } = setup({ flags: TV_BROWSER_FLAGS });

    const notPrevented = press({ key: 'ArrowRight' });

    expect(notPrevented).toBe(true);
    expect(params.nav.handleKey).not.toHaveBeenCalled();
    expect(params.seekNudge).not.toHaveBeenCalled();
  });

  it('lets OK through untouched', () => {
    const { params, press } = setup();

    const notPrevented = press({ key: 'Enter' });

    expect(notPrevented).toBe(true);
    expect(params.nav.handleKey).not.toHaveBeenCalled();
  });

  it('lets Tab through untouched', () => {
    const { params, press } = setup();

    const notPrevented = press({ key: 'Tab' });

    expect(notPrevented).toBe(true);
    expect(params.nav.handleKey).not.toHaveBeenCalled();
  });

  it('gives an open panel Back first, and stops there when it takes it', () => {
    const nav = makeNav();
    nav.overlay = 'settings';
    const onKey = vi.fn(() => true);
    const { press } = setup({ nav, panelRef: { current: { onKey } } });

    press({ key: 'Escape' });

    expect(onKey).toHaveBeenCalledWith('Back');
    expect(nav.handleKey).not.toHaveBeenCalled();
  });

  it('hands Back to the player when the open panel lets it go', () => {
    const nav = makeNav();
    nav.overlay = 'settings';
    const onKey = vi.fn(() => false);
    const { press } = setup({ nav, panelRef: { current: { onKey } } });

    press({ key: 'Escape' });

    expect(nav.handleKey).toHaveBeenCalledWith('Back');
  });
});

describe('usePlayerKeys owns the keys it takes', () => {
  it('stops a routed key before a listener behind the player sees it', () => {
    const { params } = setup({ flags: TV_BROWSER_FLAGS });
    const behind = heard(document);

    pressOn(document.body, { key: 'Escape' });

    expect(params.nav.handleKey).toHaveBeenCalledWith('Back');
    expect(behind).toEqual([]);
  });

  it('leaves the keys typed in a field to the field', () => {
    const { params } = setup();
    const field = document.body.appendChild(document.createElement('input'));

    pressOn(field, { key: ' ', code: 'Space' });
    pressOn(field, { key: 'ArrowRight' });

    expect(params.controller.togglePlay).not.toHaveBeenCalled();
    expect(params.seekNudge).not.toHaveBeenCalled();
  });

  it('leaves a chord with a modifier to the browser', () => {
    const { params, press } = setup();

    const notPrevented = press({ key: ' ', code: 'Space', ctrlKey: true });
    press({ key: 'ArrowRight', altKey: true });

    expect(notPrevented).toBe(true);
    expect(params.controller.togglePlay).not.toHaveBeenCalled();
    expect(params.seekNudge).not.toHaveBeenCalled();
  });
});

describe('usePlayerKeys locked and credits gates', () => {
  it('when locked only Back/OK leave the player; arrows are ignored', () => {
    const nav = makeNav();
    const { press } = setup({ nav, locked: true });
    press({ key: 'ArrowRight' });
    expect(nav.exit).not.toHaveBeenCalled();
    press({ key: 'Enter' });
    expect(nav.exit).toHaveBeenCalledWith('back');
  });

  it('dismisses the credits card on Back', () => {
    const nav = makeNav();
    const onBack = vi.fn();
    const { press } = setup({ nav, credits: { active: true, onBack } });

    press({ key: 'Escape' });

    expect(onBack).toHaveBeenCalledOnce();
    expect(nav.handleKey).not.toHaveBeenCalled();
  });

  it('leaves the arrows to the credits card', () => {
    const onBack = vi.fn();
    const { params, press } = setup({ credits: { active: true, onBack } });

    const notPrevented = press({ key: 'ArrowLeft' });

    expect(notPrevented).toBe(true);
    expect(params.seekNudge).not.toHaveBeenCalled();
    expect(onBack).not.toHaveBeenCalled();
  });
});

describe('usePlayerKeys arrow seek', () => {
  it('ArrowLeft/Right nudge the seek where a pointer drives the chrome, and keep it revealed', () => {
    const { params, press } = setup();
    const prevented = press({ key: 'ArrowLeft' });
    expect(params.seekNudge).toHaveBeenCalledWith(-1, 'tap');
    expect(params.nav.poke).toHaveBeenCalled();
    expect(params.nav.handleKey).not.toHaveBeenCalled();
    expect(prevented).toBe(false);
    press({ key: 'ArrowRight' });
    expect(params.seekNudge).toHaveBeenCalledWith(1, 'tap');
  });

  it('a hidden chrome out of fullscreen comes back with the seek', () => {
    const nav = makeNav();
    nav.revealed = false;
    const { params, press } = setup({ nav });
    press({ key: 'ArrowRight' });
    expect(params.seekNudge).toHaveBeenCalledWith(1, 'tap');
    expect(nav.poke).toHaveBeenCalled();
    expect(nav.rearmHide).not.toHaveBeenCalled();
  });

  it('in immersive mode (fullscreen + hidden) the chrome stays dark', () => {
    const nav = makeNav();
    nav.revealed = false;
    const controller = makeController();
    controller.fullscreen = true;
    const { params, press } = setup({ nav, controller });
    press({ key: 'ArrowLeft' });
    expect(params.seekNudge).toHaveBeenCalledWith(-1, 'tap');
    expect(nav.rearmHide).toHaveBeenCalled();
    expect(nav.poke).not.toHaveBeenCalled();
    expect(nav.handleKey).not.toHaveBeenCalled();
  });

  it('a browser TV shell only gets the seek in immersive mode', () => {
    const nav = makeNav();
    nav.revealed = false;
    const controller = makeController();
    controller.fullscreen = true;
    const { params, press } = setup({ nav, controller, flags: TV_BROWSER_FLAGS });
    press({ key: 'ArrowRight' });
    expect(params.seekNudge).toHaveBeenCalledWith(1, 'tap');
    expect(nav.rearmHide).toHaveBeenCalled();
  });

  it('marks auto-repeat as a hold, so only a held key ramps into a scrub', () => {
    const { params, press } = setup();

    press({ key: 'ArrowRight', repeat: true });
    press({ key: 'l', repeat: true });

    expect(params.seekNudge.mock.calls).toEqual([
      [1, 'hold'],
      [1, 'hold'],
    ]);
  });

  it('leaves the arrows to an open panel', () => {
    const nav = makeNav();
    nav.overlay = 'settings';
    const onKey = vi.fn(() => true);
    const { params, press } = setup({ nav, panelRef: { current: { onKey } } });

    const notPrevented = press({ key: 'ArrowRight' });

    expect(notPrevented).toBe(true);
    expect(params.seekNudge).not.toHaveBeenCalled();
    expect(onKey).not.toHaveBeenCalled();
  });
});

describe('usePlayerKeys arrow volume', () => {
  it('ArrowUp/Down step the level by 5% through the root, up to the controller ceiling', () => {
    const controller = makeController();
    controller.volume = 0.5;
    const { params, press } = setup({ controller });
    press({ key: 'ArrowUp' });
    expect(params.setVolume).toHaveBeenCalledWith(0.55);
    expect(params.controller.setVolume).not.toHaveBeenCalled();
    controller.volume = 1;
    press({ key: 'ArrowUp' });
    expect(params.setVolume).toHaveBeenLastCalledWith(1);
    controller.volumeMax = 2;
    press({ key: 'ArrowUp' });
    expect(params.setVolume).toHaveBeenLastCalledWith(1.05);
  });

  it('keeps the chrome dark in immersive mode (rearmHide, not poke)', () => {
    const nav = makeNav();
    nav.revealed = false;
    const controller = makeController();
    controller.fullscreen = true;
    controller.volume = 0.5;
    const { params, press } = setup({ nav, controller });
    press({ key: 'ArrowUp' });
    expect(params.setVolume).toHaveBeenCalled();
    expect(nav.rearmHide).toHaveBeenCalled();
    expect(nav.poke).not.toHaveBeenCalled();
    expect(params.seekNudge).not.toHaveBeenCalled();
  });
});

describe('usePlayerKeys on an engine with no KeyboardEvent.key', () => {
  it("hands a Samsung remote's Back, a keyCode alone, to the player", () => {
    const { params } = setup({ flags: TV_BROWSER_FLAGS });

    pressKeyCode(10009);

    expect(params.nav.handleKey).toHaveBeenCalledWith('Back');
  });

  it('seeks in immersive mode on an arrow reported by keyCode alone', () => {
    const nav = makeNav();
    nav.revealed = false;
    const controller = makeController();
    controller.fullscreen = true;
    const { params } = setup({ nav, controller, flags: TV_BROWSER_FLAGS });

    pressKeyCode(37);

    expect(params.seekNudge).toHaveBeenCalledWith(-1, 'tap');
  });

  it('steps the volume on an arrow reported by keyCode alone', () => {
    const controller = makeController();
    controller.volume = 0.5;
    const { params } = setup({ controller });

    pressKeyCode(40);

    expect(params.setVolume).toHaveBeenCalledWith(0.45);
  });
});

describe('usePlayerKeys listener lifecycle', () => {
  it('removes the window listener on unmount', () => {
    const { params, press, unmount } = setup();
    unmount();
    press({ key: 'Escape' });
    expect(params.nav.handleKey).not.toHaveBeenCalled();
  });
});
