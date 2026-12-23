import { useCallback, useEffect, useState } from 'react';
import type { RemoteKey } from '#ui/lib/keys/remote-keys';
import type { Overlay } from '../lib/nav';
import { LOUD_KEYS, PLAY_KEYS } from '../lib/nav-keys';
import { useOneTimer } from './use-one-timer.hook';

const HIDE_MS = 3500;

interface Watched {
  playing: boolean;
  overlay: Overlay;
}

export interface ChromeReveal {
  revealed: boolean;
  /** Reveal the chrome and (re)arm the auto-hide timer. */
  poke: () => void;
  /** Re-arm the auto-hide timer and leave the chrome as it is. */
  rearmHide: () => void;
  hide: () => void;
  /** What the chrome does about a media key that just drove the film. */
  echoKey: (key: RemoteKey) => void;
}

function useRevealed({ playing, overlay }: Watched) {
  const [revealed, setRevealed] = useState(true);
  const [seen, setSeen] = useState({ playing, overlay });
  const [quietToggle, setQuietToggle] = useState(false);

  if (seen.playing !== playing || seen.overlay !== overlay) {
    const stays = quietToggle && seen.overlay === overlay;
    setSeen({ playing, overlay });
    if (stays) {
      setQuietToggle(false);
    } else {
      setRevealed(true);
    }
  }
  return { revealed, setRevealed, setQuietToggle };
}

interface AutoHide {
  leaves: boolean;
  setRevealed: (revealed: boolean) => void;
}

function useAutoHide({ leaves, setRevealed }: AutoHide) {
  const { start, clear } = useOneTimer();
  const rearmHide = useCallback(() => {
    clear();
    if (leaves) {
      start(() => setRevealed(false), HIDE_MS);
    }
  }, [clear, start, leaves, setRevealed]);
  useEffect(rearmHide, [rearmHide]);
  return { rearmHide, clear };
}

/** Whether the chrome is drawn: it leaves on its own while a film plays with no panel
 *  open, and comes back when either changes, but for a play or pause pressed while it
 *  was away. */
export function useChromeReveal({ playing, overlay }: Watched): ChromeReveal {
  const { revealed, setRevealed, setQuietToggle } = useRevealed({ playing, overlay });
  const { rearmHide, clear } = useAutoHide({ leaves: playing && !overlay, setRevealed });

  const poke = () => {
    setRevealed(true);
    rearmHide();
  };
  const hide = () => {
    clear();
    setRevealed(false);
  };
  const echoKey = (key: RemoteKey) => {
    if (revealed || LOUD_KEYS.has(key)) {
      poke();
      return;
    }
    if (PLAY_KEYS.has(key)) {
      setQuietToggle(true);
    }
    rearmHide();
  };
  return { revealed, poke, rearmHide, hide, echoKey };
}
