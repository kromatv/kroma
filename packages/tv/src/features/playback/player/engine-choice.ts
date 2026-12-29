import type { MediaItem } from '@kromatv/client/media';
import {
  audioTracksOf,
  type Av1Files,
  canDirectPlay,
  type PlayEnv,
  tvFileCaps,
} from '@kromatv/core';
import { availableEngines, type EnginePref } from '#tv/shared/settings/engine-pref';
import { avplayAvailable, mpvAvailable, type Surface } from '#tv/shared/playback/engine';

/** The concrete backend to build for this item. */
export type Engine = 'mpv' | 'avplay' | 'video-direct' | 'video-remux';

// Null for `auto` and for an engine this platform cannot run.
function manualEngine(pref: EnginePref, tizenNative: boolean): Engine | null {
  if (pref === 'avplay' && tizenNative) {
    return 'avplay';
  }
  if (pref === 'webview') {
    return 'video-direct';
  }
  if (pref === 'remux') {
    return 'video-remux';
  }
  // Forces the master, even for a file that plays direct.
  if (pref === 'shaka') {
    return 'video-remux';
  }
  if (pref === 'mpv' && mpvAvailable()) {
    return 'mpv';
  }
  return null;
}

function autoEngine(env: PlayEnv, tizenNative: boolean, autoDirect: boolean): Engine {
  if (tizenNative) {
    return 'avplay';
  }
  if (env.platform === 'desktop' && mpvAvailable()) {
    return 'mpv';
  }
  return autoDirect ? 'video-direct' : 'video-remux';
}

export function resolveEngine(pref: EnginePref, env: PlayEnv, autoDirect: boolean): Engine {
  // A stored engine this platform no longer offers falls back to `auto`.
  const wanted = pref !== 'auto' && availableEngines().includes(pref) ? pref : 'auto';
  const tizenNative = env.platform === 'tizen' && avplayAvailable();
  return manualEngine(wanted, tizenNative) ?? autoEngine(env, tizenNative, autoDirect);
}

/** A plain, single-audio MP4 a bare TV `<video>` direct-plays natively. */
export function tvDirectPlay(item: MediaItem, set?: Av1Files): boolean {
  const container = (item.container ?? '').toLowerCase();
  if (container !== 'mp4' && container !== 'mov' && container !== 'm4v') {
    return false;
  }
  if (!canDirectPlay(item, tvFileCaps(set)).canDirectPlay) {
    return false;
  }
  return audioTracksOf(item).length <= 1;
}

// Tizen, webOS and a desktop shell are all Chromium.
export function deviceLabelFor(useMpv: boolean): string {
  if (useMpv) {
    return 'Desktop';
  }
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent || '';
  if (/Tizen/i.test(ua)) {
    return 'Samsung TV';
  }
  if (/web0?s|LG/i.test(ua)) {
    return 'LG TV';
  }
  return 'TV';
}

/** mpv / AVPlay render to their own plane behind the transparent UI, so neither
 * uses an in-page media element. */
export function surfaceFor(useMpv: boolean, useAvplay: boolean): Surface {
  if (useMpv) {
    return 'mpv';
  }
  if (useAvplay) {
    return 'avplay';
  }
  return 'video';
}

/** Video is always copied. AVPlay-direct plays the original file (direct);
 * AVPlay-master passes surround through (remux); only the hls.js AAC master
 * (webOS / MSE without AC3) re-encodes audio (transcode). */
export function playbackModeFor(flags: {
  useMpv: boolean;
  mpvDirect: boolean;
  useAvplay: boolean;
  avplayDirect: boolean;
  direct: boolean;
  aacMaster: boolean;
}): 'direct' | 'remux' | 'transcode' {
  const { useMpv, mpvDirect, useAvplay, avplayDirect, direct, aacMaster } = flags;
  if (useMpv) {
    return mpvDirect ? 'direct' : 'transcode';
  } // mpv opens the original file (master on fallback, or for a smaller picture)
  if (useAvplay) {
    return avplayDirect ? 'direct' : 'remux';
  }
  if (!direct) {
    return aacMaster ? 'transcode' : 'remux';
  }
  return 'direct';
}
