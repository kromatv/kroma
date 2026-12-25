import type {
  AudioCapabilities,
  DecoderFrameLimits,
  FrameSize,
  PlaybackCapabilities,
} from '../../hevc/capabilities';

/** One class of Google Cast device a sender plans a stream for. The Default
 *  Media Receiver cannot be asked what it decodes, so a sender starts at the
 *  first rung and steps down when the TV refuses. */
export interface GoogleCastRung {
  caps: PlaybackCapabilities;
  maxFrame?: FrameSize;
}

// Cast hands AC-3 and E-AC-3 to the HDMI sink undecoded and plays nothing when the sink cannot
// take them (https://developers.google.com/cast/docs/media).
const CAST_AUDIO: AudioCapabilities = {
  aac: true,
  mp3: true,
  opus: true,
  flac: true,
  vorbis: true,
  ac3: false,
  eac3: false,
  dts: false,
  truehd: false,
};

const FULL_HD: FrameSize = { width: 1920, height: 1080 };

const capped = (codecs: string[]): DecoderFrameLimits =>
  Object.fromEntries(codecs.map((codec) => [codec, FULL_HD]));

const GOOGLE_TV: PlaybackCapabilities = {
  hevc: true,
  hevc10bit: true,
  h264: true,
  h26410bit: false,
  av1: false,
  vp9: true,
  hdr: { hdr10: true, hdr10Plus: false, dolbyVision: false, hlg: true },
  audio: CAST_AUDIO,
  source: 'unknown',
};

const CHROMECAST: PlaybackCapabilities = {
  ...GOOGLE_TV,
  hevc: false,
  hevc10bit: false,
  vp9: false,
  hdr: { hdr10: false, hdr10Plus: false, dolbyVision: false, hlg: false },
  audio: { ...CAST_AUDIO, opus: false, flac: false, vorbis: false },
  frameLimits: capped(['h264']),
};

/** Best first: a Google TV, the same held to 1080p, then a Chromecast that
 *  draws H.264 alone. */
export const GOOGLE_CAST_RUNGS: readonly GoogleCastRung[] = [
  { caps: GOOGLE_TV },
  { caps: { ...GOOGLE_TV, frameLimits: capped(['h264', 'hevc', 'vp9']) }, maxFrame: FULL_HD },
  { caps: CHROMECAST, maxFrame: FULL_HD },
];
