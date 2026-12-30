import type { MediaItem } from '@kromatv/client/media';
import { audioTracksOf, canDecodeAudioCodec, masterNeedsAac } from './audio-support';
import {
  capabilities,
  decodableVideoCodecs,
  type FrameSize,
  type PlaybackCapabilities,
} from './capabilities';
import { canDirectPlay } from './directplay';
import {
  AVPLAY_HLS_CAPS,
  COMPUTER_TV_CAPS,
  isComputer,
  MSE_CAPS,
  NATIVE_TV_CAPS,
  SAFARI_CAPS,
} from './runtime-caps';

export type PlayerEngineKind = 'direct' | 'web-mse' | 'tizen-avplay' | 'webos' | 'desktop-mpv';

export interface PlayEnv {
  platform: 'web' | 'tizen' | 'webos' | 'desktop';
  safari: boolean;
  runtimeCaps?: PlaybackCapabilities;
  // webOS before Chromium 99 cannot decode HEVC through MSE, but plays the master natively.
  nativeHls?: boolean;
  /** Whether each question to the server takes long. A browser asks a file
   * several before its first picture, and the server's stream one. */
  far?: boolean;
}

export interface EngineDecision {
  kind: PlayerEngineKind;
  aacMaster: boolean;
  /** The box the server fits the picture in, where the viewer asked for a
   * smaller one than the file's. */
  maxFrame?: FrameSize;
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

// What Samsung's AVPlay opens from an address with ranges.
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

// AVFoundation opens nothing else.
const APPLE_CONTAINERS = new Set(['mp4', 'mov', 'm4v']);

// From LG's format tables for webOS TV: WebM and M2TS are in none of them.
const LG_CONTAINERS = new Set(['mp4', 'mov', 'm4v', 'mkv', 'ts']);

// mpv reads these with FFmpeg's own demuxers.
const MPV_CONTAINERS = new Set([
  ...AVPLAY_CONTAINERS,
  'avi',
  'asf',
  'wmv',
  'flv',
  'mpg',
  'mpeg',
  'vob',
  'ogv',
  '3gp',
]);

const NATIVE_CONTAINERS = {
  ios: APPLE_CONTAINERS,
  android: AVPLAY_CONTAINERS,
  tizen: AVPLAY_CONTAINERS,
  webos: LG_CONTAINERS,
  linux: MPV_CONTAINERS,
  macos: MPV_CONTAINERS,
  windows: MPV_CONTAINERS,
} as const;

/**
 * Whether the native clients (AVPlayer on Apple TV, Media3 on Android TV,
 * capi-media-player on a Samsung set, uMediaServer on an LG set, mpv on a computer) can open the
 * ORIGINAL file rather than the server's remux. Split by platform because
 * container support is where the players differ.
 */
export function nativeDirectPlayable(
  item: MediaItem,
  os: keyof typeof NATIVE_CONTAINERS,
  set?: Av1Files,
): boolean {
  const caps = isComputer(os) ? COMPUTER_TV_CAPS : tvFileCaps(set);
  return NATIVE_CONTAINERS[os].has(containerOf(item)) && canDirectPlay(item, caps).canDirectPlay;
}

/** `caps` as the player of a native client has them over the server's HLS
 * master, a narrower set than from a file. A television refuses the whole stream
 * for one sound it does not know, so what is left out has to reach it as AAC. */
export function nativeHlsCaps(
  os: keyof typeof NATIVE_CONTAINERS,
  caps: PlaybackCapabilities = capabilities(),
): PlaybackCapabilities {
  if (isComputer(os)) {
    return caps;
  }
  const isTelevisionMaker = os === 'tizen' || os === 'webos';
  const audio = isTelevisionMaker
    ? AVPLAY_HLS_CAPS.audio
    : { ...caps.audio, dts: false, truehd: false };
  return { ...caps, audio };
}

function webEngine(item: MediaItem, env: PlayEnv, audioIndex?: number): EngineDecision {
  const caps = env.safari ? SAFARI_CAPS : MSE_CAPS;
  // The probe before the table: a recent Chromium decodes HEVC in a bare `<video>` where the
  // hardware does.
  const probed = env.runtimeCaps ?? caps;
  const streamed = env.far && !env.safari && streamsAsItIs(item, probed);
  if (!streamed && plainCompatibleMp4(item, probed)) {
    return { kind: 'direct', aacMaster: false };
  }
  return { kind: 'web-mse', aacMaster: masterNeedsAac(item, caps, audioIndex) };
}

/**
 * Pick the playback engine and master variant for an item in an environment.
 * Engines that keep a direct→master error fallback (mpv, AVPlay, bare `<video>`)
 * may be chosen optimistically. `audioIndex` is the track played, which alone says
 * what a browser's master carries.
 */
export function selectEngine(item: MediaItem, env: PlayEnv, audioIndex?: number): EngineDecision {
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
    // webOS cannot decode AC3 or EAC3 through MSE; its native pipeline can.
    return { kind: 'webos', aacMaster: !env.nativeHls };
  }
  return webEngine(item, env, audioIndex);
}
