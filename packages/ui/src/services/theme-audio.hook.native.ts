import { useDeviceStore } from '#ui/lib/device/device-store';
// Detail-page theme playback on native. expo-video rather than expo-audio: its
// pod is already linked in, so a theme needs no extra native module.

import { useVideoPlayer, type VideoPlayer } from 'expo-video';
import { type RefObject, useCallback, useEffect, useRef, useState } from 'react';
import {
  FADE_IN_MS,
  FADE_OUT_MS,
  readThemeMuted,
  TARGET_VOLUME,
  writeThemeMuted,
} from '#ui/lib/theme-audio';
import { fadeVolume } from './volume-fade';

/** Same shape as the web half, so callers need no platform branch. */
export interface ThemeAudio {
  active: boolean;
  muted: boolean;
  toggle: () => void;
}

// Every touch of the player lives in these module-level helpers, for two
// reasons at once: expo-video releases the native object with the screen and a
// call after that throws out of the Swift bridge (React Native turns it into
// SIGABRT), and the React Compiler refuses a hook that mutates a value another
// hook returned.

function setLevel(player: VideoPlayer, level: RefObject<number>, value: number): void {
  level.current = value;
  try {
    player.volume = value;
  } catch {
    // Released with the screen; the fade that is running will stop itself.
  }
}

function pauseQuietly(player: VideoPlayer): void {
  try {
    player.pause();
  } catch {
    // Already gone.
  }
}

function playQuietly(player: VideoPlayer): boolean {
  try {
    player.play();
    return true;
  } catch {
    return false;
  }
}

function fadeOut(player: VideoPlayer, level: RefObject<number>, ms: number): () => void {
  return fadeVolume(
    { from: level.current, to: 0, ms },
    (next) => setLevel(player, level, next),
    () => pauseQuietly(player),
  );
}

function fadeIn(player: VideoPlayer, level: RefObject<number>, ms: number): () => void {
  return fadeVolume({ from: level.current, to: TARGET_VOLUME, ms }, (next) =>
    setLevel(player, level, next),
  );
}

/** Loops `themeUrl` quietly, fading in once it can play and out on the way out. */
export function useThemeAudio(themeUrl: string | null | undefined): ThemeAudio {
  const storage = useDeviceStore();
  const [muted, setMuted] = useState(() => readThemeMuted(storage));
  const stopFade = useRef(() => {});
  // Nothing here may READ from the player (see the helpers above).
  const level = useRef(0);

  const player = useVideoPlayer(themeUrl ?? null, (p) => {
    p.loop = true;
    p.volume = 0;
  });

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- keyed on the theme and its player only: another reason to run again would restart the film's theme from the top.
  useEffect(() => {
    if (!themeUrl || readThemeMuted(storage)) {
      return undefined;
    }
    setLevel(player, level, 0);
    if (!playQuietly(player)) {
      return undefined;
    }
    stopFade.current();
    stopFade.current = fadeIn(player, level, FADE_IN_MS);
    return () => {
      stopFade.current();
      fadeOut(player, level, FADE_OUT_MS);
    };
  }, [themeUrl, player]);

  const toggle = useCallback(() => {
    const next = !readThemeMuted(storage);
    writeThemeMuted(next, storage);
    setMuted(next);
    if (next || playQuietly(player)) {
      stopFade.current();
      stopFade.current = next ? fadeOut(player, level, 250) : fadeIn(player, level, 400);
    }
  }, [player, storage]);

  return { active: Boolean(themeUrl), muted, toggle };
}
