import type { Direction } from '@kromatv/spatial-nav';
import { useState } from 'react';
import { CONTROL_ACTIONS } from '#ui/components/organisms/player/hooks/control-actions';
import type { SeekPress } from '#ui/components/organisms/player/hooks/use-seek-nudge.hook';
import {
  chromeEdge,
  type ControlId,
  type Overlay,
  type Spot,
} from '#ui/components/organisms/player/lib/nav';
import { handleMediaKey } from '#ui/components/organisms/player/lib/nav-keys';
import type { PlayerCloseReason } from '#ui/components/organisms/player/types';
import type { RemoteKey } from '#ui/lib/keys/remote-keys';
import { useStableCallback } from '#ui/lib/parts/stable-callback.hook';
import { type ChromeReveal, useChromeReveal } from './use-chrome-reveal.hook';

/** Actions the top-level machine invokes; the shell wires them to the controller. */
export interface PlayerNavActions {
  togglePlay: () => void;
  /** Directional seek, -1 = back / +1 = forward, from the seek bar or the
   *  rewind/forward transport buttons. */
  seekNudge: (dir: -1 | 1, press: SeekPress) => void;
  onNext: () => void;
  sheetHasItems: boolean;
  toggleMute: () => void;
  togglePip: () => void;
  toggleFullscreen: () => void;
  /** Hand this film to another screen. Only reachable when `flags.cast` is on,
   *  which the host sets while one is in reach. */
  onCast?: () => void;
  /** Leave the player, told why: OK on the back button, Back at the top level,
   *  or the Stop media key. */
  onExit: (reason: PlayerCloseReason) => void;
}

export interface PlayerNav {
  revealed: boolean;
  overlay: Overlay;
  controls: readonly ControlId[];
  /** Where in the chrome the navigator's focus is, or null when it is elsewhere. */
  spot: Spot | null;
  /** The keys the navigator does not walk: the media keys and Back. */
  handleKey: (key: RemoteKey) => void;
  /** The chrome's answer to a press before the navigator moves (see `onKey`):
   *  a hidden chrome comes back on the first press and keeps it. */
  chromeKey: (direction: Direction) => boolean;
  /** Reveal the chrome + (re)arm the auto-hide timer (pointer move / any key). */
  poke: () => void;
  /** Re-arm the auto-hide timer WITHOUT revealing the chrome. Used by immersive
   *  media shortcuts so repeated arrow presses don't flash the UI. */
  rearmHide: () => void;
  openOverlay: (o: Exclude<Overlay, null>) => void;
  closeOverlay: () => void;
  /** Run a control's action, whether OK or a click pressed it. */
  activate: (id: ControlId) => void;
  /** Where the navigator's focus landed in the chrome, reported by the part it landed on. */
  focus: (spot: Spot) => void;
  /** The part that held the focus lost it. */
  blur: (spot: Spot) => void;
  /** Leave the player, told why, without going through the key chain. */
  exit: (reason: PlayerCloseReason) => void;
}

interface PlayerNavOptions {
  playing: boolean;
  actions: PlayerNavActions;
  /** Exactly the row as drawn (see ../lib/metrics `chromeMetrics`). */
  controls: readonly ControlId[];
}

interface ChromeNow extends PlayerNavOptions {
  chrome: ChromeReveal;
  overlay: Overlay;
  setOverlay: (overlay: Overlay) => void;
  spot: Spot | null;
}

function useHandleKey({ chrome, overlay, setOverlay, actions }: ChromeNow) {
  const stepBack = () => {
    if (overlay) {
      setOverlay(null);
    } else if (chrome.revealed) {
      chrome.hide();
    } else {
      actions.onExit('back');
    }
  };
  return useStableCallback((key: RemoteKey) => {
    if (handleMediaKey(key, actions)) {
      chrome.echoKey(key);
    } else if (key === 'Back') {
      stepBack();
    }
  });
}

function useChromeKey({ chrome, setOverlay, spot, actions, controls }: ChromeNow) {
  return useStableCallback((direction: Direction): boolean => {
    if (!chrome.revealed && spot === 'skip') {
      return false;
    }
    chrome.poke();
    if (!chrome.revealed) {
      return true;
    }
    const edge = chromeEdge({ direction, spot, controls });
    if (edge === 'hide') {
      chrome.hide();
    }
    if (edge === 'sheet' && actions.sheetHasItems) {
      setOverlay('sheet');
    }
    return edge !== null;
  });
}

/**
 * What the player decides about its chrome (§3): whether it is shown and for how
 * long, which panel is open, what each control does, and what Back and the media
 * keys mean. WHERE the focus is, and where a direction takes it, is the
 * navigator's, as on every other screen; the chrome's parts report it here.
 */
export function usePlayerNav(options: PlayerNavOptions): PlayerNav {
  const { playing, actions, controls } = options;
  const [overlay, setOverlay] = useState<Overlay>(null);
  const [spot, setSpot] = useState<Spot | null>(null);
  const chrome = useChromeReveal({ playing, overlay });
  const now = { ...options, chrome, overlay, setOverlay, spot };

  return {
    revealed: chrome.revealed,
    poke: chrome.poke,
    rearmHide: chrome.rearmHide,
    overlay,
    controls,
    spot,
    handleKey: useHandleKey(now),
    chromeKey: useChromeKey(now),
    openOverlay: setOverlay,
    closeOverlay: () => setOverlay(null),
    activate: useStableCallback((id: ControlId) => CONTROL_ACTIONS[id](actions, setOverlay)),
    focus: setSpot,
    blur: (at: Spot) => setSpot((was) => (was === at ? null : was)),
    exit: actions.onExit,
  };
}
