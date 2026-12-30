import type { MediaItem } from '@kromatv/client/media';
import {
  audioTracksOf,
  type Av1Files,
  canDirectPlay,
  type PlayEnv,
  tvFileCaps,
} from '@kromatv/core';
import { availableEngines, type EnginePref } from '#tv/shared/settings/engine-pref';
import { avplayAvailable } from '#tv/shared/playback/engine';

/** The concrete backend to build for this item. */
export type Engine = 'avplay' | 'video-direct' | 'video-remux';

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
  return null;
}

function autoEngine(tizenNative: boolean, autoDirect: boolean): Engine {
  if (tizenNative) {
    return 'avplay';
  }
  return autoDirect ? 'video-direct' : 'video-remux';
}

export function resolveEngine(pref: EnginePref, env: PlayEnv, autoDirect: boolean): Engine {
  // A stored engine this platform no longer offers falls back to `auto`.
  const wanted = pref !== 'auto' && availableEngines().includes(pref) ? pref : 'auto';
  const tizenNative = env.platform === 'tizen' && avplayAvailable();
  return manualEngine(wanted, tizenNative) ?? autoEngine(tizenNative, autoDirect);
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

export function deviceLabelFor(): string {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent || '';
  if (/Tizen/i.test(ua)) {
    return 'Samsung TV';
  }
  if (/web0?s|LG/i.test(ua)) {
    return 'LG TV';
  }
  return 'TV';
}

/** Video is always copied. AVPlay-direct plays the original file (direct);
 * AVPlay-master passes surround through (remux); only the hls.js AAC master
 * (webOS / MSE without AC3) re-encodes audio (transcode). */
export function playbackModeFor(flags: {
  useAvplay: boolean;
  avplayDirect: boolean;
  direct: boolean;
  aacMaster: boolean;
}): 'direct' | 'remux' | 'transcode' {
  const { useAvplay, avplayDirect, direct, aacMaster } = flags;
  if (useAvplay) {
    return avplayDirect ? 'direct' : 'remux';
  }
  if (!direct) {
    return aacMaster ? 'transcode' : 'remux';
  }
  return 'direct';
}
