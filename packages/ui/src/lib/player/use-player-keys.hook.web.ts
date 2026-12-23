// Web / browser-TV key source: one window keydown listener. Tizen, webOS, the
// desktop shell and the browser all deliver the remote as keyboard events,
// normalized by `resolveRemoteKey` (@kromatv/core). The native counterpart is
// `usePlayerKeys.ts`; Vite resolves `.web` first, Metro takes the plain file.

import { useEffect, useEffectEvent } from 'react';
import type { SeekPress } from '#ui/components/organisms/player/hooks/use-seek-nudge.hook';
import { volumeStep } from '#ui/components/organisms/player/lib/fmt';
import {
  type PlayerKeysParams,
  routeRemoteKey,
} from '#ui/components/organisms/player/lib/player-keys';
import { holdsCaret } from '#ui/lib/dom/dom';
import { useFocusServices } from '#ui/lib/focus/focus-services-context';
import { type RemoteKey, resolveRemoteKey } from '#ui/lib/keys/remote-keys';

function takeKey(e: KeyboardEvent): void {
  e.preventDefault();
  e.stopPropagation();
}

type Params = Readonly<PlayerKeysParams>;
type Shortcut = (params: Params, event: KeyboardEvent) => boolean;

function pressOf(e: KeyboardEvent): SeekPress {
  return e.repeat ? 'hold' : 'tap';
}

function isImmersive({ nav, controller, flags }: Params): boolean {
  return flags.fullscreen && controller.fullscreen && !nav.revealed;
}

// In immersive mode (fullscreen + chrome hidden) a media shortcut keeps the UI
// dark, the stage echoing what happened instead; elsewhere it reveals the chrome.
function keepChrome(params: Params): void {
  if (isImmersive(params)) {
    params.nav.rearmHide();
  } else {
    params.nav.poke();
  }
}

const togglePlay: Shortcut = ({ nav, controller }, e) => {
  e.preventDefault();
  nav.poke();
  controller.togglePlay();
  return true;
};

const toggleFullscreen: Shortcut = ({ nav, controller, flags }) => {
  if (!flags.fullscreen) {
    return false;
  }
  nav.poke();
  controller.toggleFullscreen();
  return true;
};

const toggleMute: Shortcut = ({ nav, controller, flags }) => {
  if (!flags.volume) {
    return false;
  }
  nav.poke();
  controller.toggleMute();
  return true;
};

const seekBy =
  (direction: -1 | 1): Shortcut =>
  (params, e) => {
    keepChrome(params);
    params.seekNudge(direction, pressOf(e));
    return true;
  };

const LETTERS: ReadonlyMap<string | undefined, Shortcut> = new Map([
  ['k', togglePlay],
  ['f', toggleFullscreen],
  ['m', toggleMute],
  ['j', seekBy(-1)],
  ['l', seekBy(1)],
]);

const letterShortcut: Shortcut = (params, e) => {
  const letter = e.code === 'Space' ? 'k' : e.key?.toLowerCase();
  return LETTERS.get(letter)?.(params, e) ?? false;
};

// On the web (flags.volume = true), ArrowUp/Down adjust volume globally: no
// need to focus the volume control first. Skipped when a panel is open so
// D-pad navigation inside the panel still works.
const arrowVolumeShortcut: Shortcut = (params, e) => {
  const { nav, controller, flags } = params;
  if (!flags.volume || nav.overlay) {
    return false;
  }
  const key = resolveRemoteKey(e);
  if (key !== 'Up' && key !== 'Down') {
    return false;
  }
  takeKey(e);
  keepChrome(params);
  const dir = key === 'Up' ? 1 : -1;
  params.setVolume(volumeStep(controller.volume, dir, controller.volumeMax ?? 1));
  return true;
};

function hasPrompt({ nav, credits, resume, postPlay }: Params): boolean {
  return Boolean(nav.overlay || credits?.active || resume?.active || postPlay?.active);
}

// ArrowLeft/Right seek like YouTube's: a tap is 10 s, taps add up, a held key
// ramps (see useSeekNudge). Where the flags ask for it (the web client), the
// arrows are always a seek: hovering moves the focus and Tab walks the row, so
// the D-pad never needs them. The 10-foot app keeps them for walking the
// controls, and only gets the seek in immersive mode (fullscreen + chrome hidden).
const arrowSeekShortcut: Shortcut = (params, e) => {
  const key = resolveRemoteKey(e);
  if (key !== 'Left' && key !== 'Right') {
    return false;
  }
  if (hasPrompt(params) || !(params.flags.arrowSeek || isImmersive(params))) {
    return false;
  }
  takeKey(e);
  return seekBy(key === 'Left' ? -1 : 1)(params, e);
};

const runShortcut: Shortcut = (params, e) =>
  (!params.postPlay?.active && letterShortcut(params, e)) ||
  arrowSeekShortcut(params, e) ||
  arrowVolumeShortcut(params, e);

function belongsElsewhere(e: KeyboardEvent): boolean {
  if (e.metaKey || e.ctrlKey || e.altKey) {
    return true;
  }
  return e.target instanceof Element && holdsCaret(e.target);
}

function lockedKey(e: KeyboardEvent, p: Params): void {
  const key = resolveRemoteKey(e);
  if (key !== 'Back' && key !== 'Enter') {
    return;
  }
  takeKey(e);
  routeRemoteKey(p, key);
}

const WALKED: ReadonlySet<RemoteKey> = new Set(['Up', 'Down', 'Left', 'Right', 'Enter']);

/** The single window keydown router. One stable listener always sees the latest
 * render, so re-renders never re-subscribe. It listens in the capture phase and
 * stops every press it routes, so the navigator and the screen behind the player
 * never act on the same press; the directions and OK it leaves to the navigator. A field holding the caret keeps its
 * keys, and a chord with Meta, Control or Alt stays the browser's. */
export function usePlayerKeys(params: Readonly<PlayerKeysParams>): void {
  const {
    mirror: { redeliverKey },
  } = useFocusServices();
  const onKeyDown = useEffectEvent((e: KeyboardEvent) => {
    if (belongsElsewhere(e)) {
      return;
    }
    if (params.locked) {
      lockedKey(e, params);
      return;
    }
    if (runShortcut(params, e)) {
      return;
    }
    const remote = resolveRemoteKey(e);
    if (!remote || WALKED.has(remote)) {
      return;
    }
    takeKey(e);
    routeRemoteKey(params, remote);
  });

  const active = params.active !== false;
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    window.addEventListener('keydown', redeliverKey, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.removeEventListener('keydown', redeliverKey, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [redeliverKey, active]);
}

export type { PlayerKeysParams };
