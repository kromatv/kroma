import { Platform } from 'react-native';
import { isTizenRuntime, isWebOsRuntime } from '../device/platform';
import { tvBrowserPlaysAv1 } from './tv-av1';
import { COMPUTER_TV_CAPS, isComputer } from './runtime-caps';
import { supportsType } from './type-support';

// The two HEVC sample entries: platforms disagree on which one they accept.
const PROBE = {
  hevcMain: 'video/mp4; codecs="hvc1.1.6.L93.B0"',
  hevcMainAlt: 'video/mp4; codecs="hev1.1.6.L93.B0"',
  hevcMain10: 'video/mp4; codecs="hvc1.2.4.L120.B0"',
  h264High: 'video/mp4; codecs="avc1.640028"',
  // The two profiles of a 10-bit H.264: High 10 for 4:2:0 and High 4:4:4 Predictive for 4:4:4. A
  // player can draw one and show the other black.
  h264High10: 'video/mp4; codecs="avc1.6E0028"',
  h264High444: 'video/mp4; codecs="avc1.F40028"',
  av1Main: 'video/mp4; codecs="av01.0.05M.08"',
  vp9: 'video/webm; codecs="vp09.00.10.08"',
  // Profile 5, level 6: Dolby Vision in a single layer.
  dolbyVision: 'video/mp4; codecs="dvh1.05.06"',
} as const;

// Chrome and Firefox decode none of these. Safari on a Mac and televisions take AC3 and EAC3.
const AUDIO_PROBE = {
  aac: 'audio/mp4; codecs="mp4a.40.2"',
  ac3: 'audio/mp4; codecs="ac-3"',
  eac3: 'audio/mp4; codecs="ec-3"',
  flac: 'audio/ogg; codecs="flac"',
  opus: 'audio/webm; codecs="opus"',
  mp3: 'audio/mpeg',
  vorbis: 'audio/webm; codecs="vorbis"',
} as const;

export interface AudioCapabilities {
  aac: boolean;
  ac3: boolean;
  eac3: boolean;
  dts: boolean;
  truehd: boolean;
  flac: boolean;
  opus: boolean;
  mp3: boolean;
  vorbis: boolean;
}

export interface FrameSize {
  width: number;
  height: number;
}

/** The largest frame each video decoder accepts, keyed by the codec name an
 * item carries (ffprobe's: `hevc`, `h264`, `av1`, `vp9`). A codec with no entry
 * is not gated on size. */
export type DecoderFrameLimits = Readonly<Record<string, FrameSize>>;

/** Which HDR systems this device renders, one answer each: a set that draws
 * HDR10 but not Dolby Vision is not the same set as one that draws both, which is
 * the whole reason a single `hdr` flag could not be matched against. */
export interface HdrCapabilities {
  hdr10: boolean;
  hdr10Plus: boolean;
  dolbyVision: boolean;
  hlg: boolean;
}

export interface PlaybackCapabilities {
  hevc: boolean;
  hevc10bit: boolean;
  h264: boolean;
  h26410bit: boolean;
  av1: boolean;
  vp9: boolean;
  hdr: HdrCapabilities;
  /** Absent where the runtime will not say, which gates nothing. */
  frameLimits?: DecoderFrameLimits;
  audio: AudioCapabilities;
  source: 'mediaSource' | 'videoElement' | 'platform-tv' | 'unknown';
}

function detectHdr(): boolean {
  if (typeof globalThis.matchMedia !== 'function') {
    return false;
  }
  return (
    globalThis.matchMedia('(dynamic-range: high)').matches ||
    globalThis.matchMedia('(video-dynamic-range: high)').matches
  );
}

// HDR10 and HLG only need a wide display. Dolby Vision needs a decoder, so it is probed. No
// browser applies HDR10+.
function detectHdrFormats(): HdrCapabilities {
  const panel = detectHdr();
  return {
    hdr10: panel,
    hdr10Plus: false,
    dolbyVision: supportsType(PROBE.dolbyVision),
    hlg: panel,
  };
}

// React Native has no `canPlayType`, so every probe would say no. Read from `navigator.product`,
// as a server render has no document either.
function isReactNative(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    (navigator as { product?: string }).product === 'ReactNative'
  );
}

export function detectCapabilities(frameLimits?: DecoderFrameLimits): PlaybackCapabilities {
  const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent;
  const onPlatform = isTizenRuntime(ua) || isWebOsRuntime(ua) || isReactNative();
  return { ...(onPlatform ? platformCapabilities(ua) : browserCapabilities()), frameLimits };
}

function platformCapabilities(ua: string): PlaybackCapabilities {
  const os: string = isReactNative() ? Platform.OS : '';
  if (isComputer(os)) {
    return COMPUTER_TV_CAPS;
  }
  const apple = os === 'ios';
  return {
    hevc: true,
    hevc10bit: true,
    h264: true,
    // No platform reports its H.264 profiles, and a wrong yes draws nothing.
    h26410bit: false,
    av1: tvBrowserPlaysAv1(ua),
    vp9: true,
    // No platform reports its HDR systems, and a panel still draws the base layer of one it
    // lacks, so all four are claimed.
    hdr: { hdr10: true, hdr10Plus: true, dolbyVision: true, hlg: true },
    audio: {
      aac: true,
      ac3: true,
      eac3: true,
      dts: !apple,
      truehd: !apple,
      flac: true,
      opus: true,
      mp3: true,
      vorbis: true,
    },
    source: 'platform-tv',
  };
}

function browserCapabilities(): PlaybackCapabilities {
  return {
    hevc: supportsType(PROBE.hevcMain) || supportsType(PROBE.hevcMainAlt),
    hevc10bit: supportsType(PROBE.hevcMain10),
    h264: supportsType(PROBE.h264High),
    h26410bit: supportsType(PROBE.h264High10) && supportsType(PROBE.h264High444),
    av1: supportsType(PROBE.av1Main),
    vp9: supportsType(PROBE.vp9),
    hdr: detectHdrFormats(),
    audio: browserAudio(),
    source: globalThis.MediaSource === undefined ? 'videoElement' : 'mediaSource',
  };
}

function browserAudio(): AudioCapabilities {
  return {
    aac: supportsType(AUDIO_PROBE.aac),
    ac3: supportsType(AUDIO_PROBE.ac3),
    eac3: supportsType(AUDIO_PROBE.eac3),
    dts: false, // never decodable in a browser
    truehd: false,
    flac: supportsType(AUDIO_PROBE.flac) || supportsType('audio/mp4; codecs="fLaC"'),
    opus: supportsType(AUDIO_PROBE.opus),
    mp3: supportsType(AUDIO_PROBE.mp3),
    vorbis: supportsType(AUDIO_PROBE.vorbis),
  };
}

// A platform does not change while it runs, so this is probed once.
const DETECTED = detectCapabilities();
const SNAPSHOT: PlaybackCapabilities = Object.freeze({
  ...DETECTED,
  audio: Object.freeze(DETECTED.audio),
  hdr: Object.freeze(DETECTED.hdr),
});
export function capabilities(): PlaybackCapabilities {
  return SNAPSHOT;
}

/**
 * The audio codecs this device can decode, named the way the server names them
 * (ffprobe's `codec_name`, which is what an item's audio tracks carry).
 *
 * This is what a player sends as `copyCodecs`: the server stream-copies audio by
 * default and only re-encodes what this list leaves out, so a device that never
 * declares anything is served a copy of everything and plays whatever it cannot
 * decode as silence.
 */
export function decodableAudioCodecs(caps: PlaybackCapabilities = capabilities()): string[] {
  return Object.entries(caps.audio)
    .filter(([, decodable]) => decodable)
    .map(([codec]) => codec);
}

/**
 * What this device declares it can draw, named the way the server names it
 * (ffprobe's `codec_name`, which is what an item's video stream carries) plus one
 * name that is not a codec: `h26410bit`, for H.264 above 8 bits.
 *
 * This is what a player sends as `videoCodecs`: the server stream-copies video by
 * default and only re-encodes a source this list leaves out, so a device that
 * declares nothing is served a copy and shows a black picture for anything it
 * cannot decode. A codec name carries no bit depth, which is why the deep
 * H.264 case has a name of its own; HEVC has none, so `hevc` is declared only
 * where 10-bit HEVC decodes too, one name covering both depths. A television
 * never declares `av1`, even one that opens AV1 files: no maker says its player
 * takes AV1 from an HLS master.
 */
export function decodableVideoCodecs(caps: PlaybackCapabilities = capabilities()): string[] {
  const declared: PlaybackCapabilities = {
    ...caps,
    hevc: caps.hevc && caps.hevc10bit,
    av1: caps.av1 && caps.source !== 'platform-tv',
  };
  return (['hevc', 'h264', 'h26410bit', 'av1', 'vp9'] as const).filter((codec) => declared[codec]);
}
