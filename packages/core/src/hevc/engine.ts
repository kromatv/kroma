import type { MediaItem } from '@kromatv/client/media';
import { audioTracksOf, canDecodeAudioCodec, masterNeedsAac } from './audio-support';
import { decodableVideoCodecs, type PlaybackCapabilities } from './capabilities';
import { canDirectPlay } from './directplay';
import { MSE_CAPS, NATIVE_TV_CAPS, SAFARI_CAPS } from './runtime-caps';

export type PlayerEngineKind = 'direct' | 'web-mse' | 'tizen-avplay' | 'webos' | 'desktop-mpv';

export interface PlayEnv {
  platform: 'web' | 'tizen' | 'webos' | 'desktop';
  safari: boolean;
  runtimeCaps?: PlaybackCapabilities;
  // Legacy webOS (Chromium < 99) cannot decode HEVC through MSE but plays the
  // master natively; prefer the platform's HLS pipeline over MSE/hls.js there.
  nativeHls?: boolean;
  /** Whether each question to the server takes long. A browser asks a file
   * several before its first picture, and the server's stream one. */
  far?: boolean;
}

export interface EngineDecision {
  kind: PlayerEngineKind;
  aacMaster: boolean;
}

const MP4_CONTAINERS = new Set(['mp4', 'mov', 'm4v', 'm4a', 'isom']);

const containerOf = (item: MediaItem) => (item.container ?? '').toLowerCase();

function plainCompatibleMp4(item: MediaItem, caps: PlaybackCapabilities): boolean {
  if (!MP4_CONTAINERS.has(containerOf(item)) || !canDirectPlay(item, caps).canDirectPlay) {
    return false;
  }
  const [only, ...others] = audioTracksOf(item);
  return only !== undefined && others.length === 0 && canDecodeAudioCodec(only.codec, caps);
}

function streamsAsItIs({ video }: MediaItem, caps: PlaybackCapabilities): boolean {
  return video != null && decodableVideoCodecs(caps).includes(video.codec);
}

// Containers Samsung AVPlay demuxes natively from a plain HTTP(S) URL with
// Range support.
const AVPLAY_CONTAINERS = new Set(['mp4', 'mov', 'm4v', 'mkv', 'webm', 'ts', 'm2ts']);

/** Whether this television opens AV1 files, which no table can say for every
 * set of a platform. */
export type Av1Files = Pick<PlaybackCapabilities, 'av1'>;

/** What this television's own player opens as a file: every set's table, and AV1
 * where this one has it. */
export function tvFileCaps({ av1 }: Av1Files = NATIVE_TV_CAPS): PlaybackCapabilities {
  return { ...NATIVE_TV_CAPS, av1 };
}

/** Whether Tizen's native AVPlay can play the ORIGINAL file with no server
 * remux. Audio is not a gate; the engine falls back to the HLS master on a real
 * playback error. */
export function avplayDirectPlayable(item: MediaItem, set?: Av1Files): boolean {
  return (
    AVPLAY_CONTAINERS.has(containerOf(item)) && canDirectPlay(item, tvFileCaps(set)).canDirectPlay
  );
}

// AVFoundation demuxes the QuickTime/MP4 family and nothing else: no Matroska,
// no WebM, no MPEG-TS, and no framework flag turns one on.
const APPLE_CONTAINERS = new Set(['mp4', 'mov', 'm4v']);

// LG's AV format tables for webOS TV name the QuickTime family, Matroska and
// MPEG-TS; WebM and M2TS are in none of them, so those take the remux.
const LG_CONTAINERS = new Set(['mp4', 'mov', 'm4v', 'mkv', 'ts']);

const NATIVE_CONTAINERS = {
  ios: APPLE_CONTAINERS,
  android: AVPLAY_CONTAINERS,
  tizen: AVPLAY_CONTAINERS,
  webos: LG_CONTAINERS,
} as const;

/**
 * Whether the native clients (AVPlayer on Apple TV, Media3 on Android TV,
 * capi-media-player on a Samsung set, uMediaServer on an LG set) can open the
 * ORIGINAL file rather than the server's remux. Split by platform because
 * container support is where the players differ.
 */
export function nativeDirectPlayable(
  item: MediaItem,
  os: keyof typeof NATIVE_CONTAINERS,
  set?: Av1Files,
): boolean {
  return (
    NATIVE_CONTAINERS[os].has(containerOf(item)) &&
    canDirectPlay(item, tvFileCaps(set)).canDirectPlay
  );
}

function webEngine(item: MediaItem, env: PlayEnv): EngineDecision {
  const caps = env.safari ? SAFARI_CAPS : MSE_CAPS;
  // Prefer the probed runtime over the static table: modern Chromium
  // hardware-decodes HEVC in a bare `<video>` where available.
  const probed = env.runtimeCaps ?? caps;
  const streamed = env.far && !env.safari && streamsAsItIs(item, probed);
  if (!streamed && plainCompatibleMp4(item, probed)) {
    return { kind: 'direct', aacMaster: false };
  }
  return { kind: 'web-mse', aacMaster: masterNeedsAac(item, caps) };
}

/**
 * Pick the playback engine and master variant for an item in an environment.
 * Engines that keep a direct→master error fallback (mpv, AVPlay, bare `<video>`)
 * may be chosen optimistically.
 */
export function selectEngine(item: MediaItem, env: PlayEnv): EngineDecision {
  if (env.platform === 'desktop') {
    return { kind: 'desktop-mpv', aacMaster: false };
  }
  if (env.platform === 'tizen') {
    return { kind: 'tizen-avplay', aacMaster: false };
  }
  if (env.platform === 'webos') {
    if (plainCompatibleMp4(item, NATIVE_TV_CAPS)) {
      return { kind: 'direct', aacMaster: false };
    }
    // The webOS MSE/hls.js path cannot decode AC3/EAC3; the TV's native pipeline can.
    return { kind: 'webos', aacMaster: !env.nativeHls };
  }
  return webEngine(item, env);
}
