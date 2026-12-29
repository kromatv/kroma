import type { MediaItem } from '@kromatv/client/media';
import {
  beyondDecoder,
  nativeDirectPlayable,
  type PlaybackCapabilities,
  type PlayEnv,
  servedAudioFilter,
} from '@kromatv/core';
import { nativePlayerDevice, nativePlayerOs } from '@kromatv/ui/native-player';
import type { EnginePref } from '#tv/shared/settings/engine-pref';
import { nativeMasterUrl } from '#tv/features/playback/player/native-master-url';
import type { CreateEngineArgs, OpeningArgs } from '#tv/features/playback/player/playback-backend';
import type { Surface, TvEngine } from '#tv/shared/playback/engine';
import { ExpoVideoEngine } from '#tv/features/playback/player/expo-video-engine';
import { VlcEngine } from '#tv/features/playback/player/vlc-engine';
import { vlcAvailable } from '#tv/shared/playback/vlc-plane';

export type { Surface };

export type Engine = 'expo-direct' | 'expo-remux' | 'vlc';

/** The resolved backend plan for an item. Only what the SHARED hook reads is
 * declared here; anything a backend needs purely for its own `createTvEngine`
 * stays private to that backend's plan (the browser half carries five engines'
 * worth of flags this one has no counterpart for). */
export interface EnginePlan {
  eng: Engine;
  surface: Surface;
  playbackMode: 'direct' | 'remux' | 'transcode';
  deviceLabel: string;
  rebuildKey: string;
}

/**
 * Direct-play or remux. `nativeDirectPlayable` asks whether this platform's
 * player can open the original file (container, video codec, audio codec);
 * when it can't, the server's remux-only pipeline repackages it instead. It
 * takes the OS because the two native players disagree about containers
 * (AVFoundation has no Matroska demuxer, Media3 does).
 *
 * The engine preference is honoured only where meaningful: `remux` forces the
 * server path even for a file the device could open directly. The
 * browser-only prefs (avplay / mpv / webview) fall through to automatic.
 */
export function planEngine(
  item: MediaItem,
  _env: PlayEnv,
  pref: EnginePref,
  playbackCapabilities?: PlaybackCapabilities,
): EnginePlan {
  const os = nativePlayerOs();
  // Before any preference, VLC included: decoders of its own answer a codec the platform lacks,
  // not a frame its hardware refuses.
  const oversized = beyondDecoder(item, playbackCapabilities) != null;
  // VLC carries its own decoders, so it takes the original file, by name only.
  if (!oversized && pref === 'vlc' && vlcAvailable()) {
    return {
      eng: 'vlc',
      surface: 'vlc',
      playbackMode: 'direct',
      deviceLabel: nativePlayerDevice(),
      rebuildKey: 'vlc',
    };
  }
  const direct =
    pref !== 'remux' && !oversized && nativeDirectPlayable(item, os, playbackCapabilities);
  const eng: Engine = direct ? 'expo-direct' : 'expo-remux';
  return {
    eng,
    surface: 'video',
    // The native players decode AC-3 and E-AC-3, so the master's audio is never encoded again.
    playbackMode: direct ? 'direct' : 'remux',
    // No user agent on native.
    deviceLabel: nativePlayerDevice(),
    rebuildKey: eng,
  };
}

/** Build the backend for a resolved plan. Always succeeds: unlike the web
 * `<video>` path there is no element to wait for, the player owns its surface -
 * which is also why `dom` is ignored here. */
export function createTvEngine({
  plan: { eng },
  rendition: initialRendition,
  ...args
}: CreateEngineArgs<EnginePlan>): TvEngine | null {
  if (eng === 'vlc') {
    return new VlcEngine({ ...args, initialRendition, direct: true });
  }
  return new ExpoVideoEngine({ ...args, initialRendition, direct: eng === 'expo-direct' });
}

/** The master the engine of `plan` opens a title at, or null where it opens the
 * file. */
export function masterUrl({
  plan: { eng },
  audioFilter,
  ...opening
}: OpeningArgs<EnginePlan>): string | null {
  const isFile = eng === 'vlc' || (eng === 'expo-direct' && audioFilter === 'off');
  return isFile ? null : nativeMasterUrl({ ...opening, sound: servedAudioFilter(audioFilter) });
}
