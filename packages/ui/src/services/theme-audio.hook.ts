import { isClipHeard } from '#ui/lib/clip/clip-voice';
import { useOnClipVoice } from '#ui/lib/clip/on-clip-voice.hook';
import { type DeviceStore, useDeviceStore } from '#ui/lib/device/device-store';
// Detail-page theme playback, web (Tizen / webOS / desktop / browser).
//
// Built on `new Audio()`, which is the whole reason this file exists separately:
// React Native has no such constructor, and reaching for it there threw a
// ReferenceError the runtime turned into SIGABRT, so opening a series page
// killed the app outright. The native half (theme-audio.hook.native.ts) is the same
// feature on an expo-video player; this plain file is the one a consumer's tsc
// reads, so it must not import an Expo package.
//
// Everything the DESIGN specifies - the quiet level, the fade timings, the mute
// preference and the key it lives under - is shared with the native half in
// ./lib/theme-audio. Only the machinery differs.

import { useEffect, useRef, useState } from 'react';
import { readThemeMuted, writeThemeMuted } from '#ui/lib/theme-audio';
import { ThemeElement } from './theme-element';

/** Autoplay with sound may be refused until the first gesture on the page. */
function onFirstGesture(run: () => void): () => void {
  document.addEventListener('pointerdown', run, { once: true });
  document.addEventListener('keydown', run, { once: true });
  return () => {
    document.removeEventListener('pointerdown', run);
    document.removeEventListener('keydown', run);
  };
}

const mayPlay = (storage: DeviceStore | null) => !readThemeMuted(storage) && !isClipHeard();

/** Same shape as the native half, so callers need no platform branch. */
export interface ThemeAudio {
  /** Whether a theme is available gates whether the mute toggle renders. */
  active: boolean;
  muted: boolean;
  toggle: () => void;
}

/**
 * Plex-style theme playback for a detail page: loops `themeUrl` at a low volume,
 * fading in once it can play and fading out + stopping on unmount (i.e. when the
 * user hits Play or navigates away).
 *
 * Browsers gate autoplay-with-sound behind a user gesture arriving on this page
 * via a click usually satisfies that, and a one-shot pointer/key fallback covers
 * the rest. The mute preference is persisted per device so it survives the trip
 * between pages; React state mirrors it only for the toggle icon (kept SSR-safe
 * by starting unmuted and syncing on mount).
 */
export function useThemeAudio(themeUrl: string | null | undefined): ThemeAudio {
  const storage = useDeviceStore();
  const [muted, setMuted] = useState(false);
  const playing = useRef<ThemeElement | null>(null);

  // Reflect the stored preference once mounted (no storage read during SSR).
  // oxlint-disable-next-line react-compiler/set-state-in-effect -- storage is read after mount only, so hydration matches the server's unmuted icon.
  useEffect(() => setMuted(readThemeMuted(storage)), [storage]);

  useEffect(() => {
    if (!themeUrl) {
      return undefined;
    }
    const theme = new ThemeElement(new Audio(themeUrl));
    playing.current = theme;
    const start = () => {
      if (theme.paused && mayPlay(storage)) {
        theme.start();
      }
    };
    const forget = onFirstGesture(start);
    start();
    return () => {
      forget();
      playing.current = null;
      theme.leave();
    };
  }, [themeUrl, storage]);

  const settle = () => {
    if (mayPlay(storage)) {
      playing.current?.unmute();
    } else {
      playing.current?.mute();
    }
  };
  useOnClipVoice(settle);

  const toggle = () => {
    const next = !readThemeMuted(storage);
    writeThemeMuted(next, storage);
    setMuted(next);
    settle();
  };

  return { active: Boolean(themeUrl), muted, toggle };
}
