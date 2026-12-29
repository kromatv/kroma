import { type VideoPlayer, useVideoPlayer } from 'expo-video';
import { useEffect, useMemo, useState } from 'react';
import { isClipHeard } from '#ui/lib/clip/clip-voice';
import { useOnClipVoice } from '#ui/lib/clip/on-clip-voice.hook';
import { useDeviceStore } from '#ui/lib/device/device-store';
import {
  FADE_IN_MS,
  FADE_OUT_MS,
  readThemeMuted,
  TARGET_VOLUME,
  writeThemeMuted,
} from '#ui/lib/theme-audio';
import type { ThemeAudio } from './theme-audio.hook';
import { fadeVolume } from './volume-fade';

// Detail-page theme playback on native. expo-video rather than expo-audio: its
// pod is already linked in, so a theme needs no extra native module.

const MUTE_MS = 250;
const UNMUTE_MS = 400;

const nothing = () => undefined;

function quietly(call: () => void): boolean {
  try {
    call();
    return true;
  } catch {
    return false;
  }
}

function write(player: VideoPlayer, volume: number): void {
  player.volume = volume;
}

/** One theme on a native player. expo-video releases the native object with the
 *  screen and a call after that throws out of the Swift bridge, which React
 *  Native turns into SIGABRT: so every call is guarded, and the level is kept
 *  here because even READING it from a released player throws. */
function themeOn(player: VideoPlayer) {
  let level = 0;
  let stopFade: () => void = nothing;

  const set = (next: number) => {
    level = next;
    quietly(() => write(player, next));
  };
  const fadeTo = (to: number, ms: number, onEnd?: () => void) => {
    stopFade();
    stopFade = fadeVolume({ from: level, to, ms }, set, onEnd);
  };

  return {
    silence: () => set(0),
    leave: (ms: number) => fadeTo(0, ms, () => quietly(() => player.pause())),
    enter: (ms: number) => {
      if (!isClipHeard() && quietly(() => player.play())) {
        fadeTo(TARGET_VOLUME, ms);
      }
    },
  };
}

function useThemeOf(themeUrl: string | null | undefined) {
  const player = useVideoPlayer(themeUrl ?? null, (p) => {
    p.loop = true;
    p.volume = 0;
  });
  return useMemo(() => themeOn(player), [player]);
}

/** Loops `themeUrl` quietly, fading in once it can play and out on the way out. */
export function useThemeAudio(themeUrl: string | null | undefined): ThemeAudio {
  const storage = useDeviceStore();
  const [muted, setMuted] = useState(() => readThemeMuted(storage));
  const theme = useThemeOf(themeUrl);

  useEffect(() => {
    if (!themeUrl || readThemeMuted(storage)) {
      return undefined;
    }
    theme.silence();
    theme.enter(FADE_IN_MS);
    return () => theme.leave(FADE_OUT_MS);
  }, [themeUrl, theme, storage]);

  const settle = () => {
    if (themeUrl && !readThemeMuted(storage) && !isClipHeard()) {
      theme.enter(UNMUTE_MS);
    } else {
      theme.leave(MUTE_MS);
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
