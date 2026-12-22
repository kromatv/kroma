// Static playback capabilities of the two mobile runtimes, and the pure
// direct-vs-master source decision built on the shared @kromatv/core direct-play
// primitives (same model as the TV engines).
//
// iOS drives AVPlayer, Android drives ExoPlayer (both via expo-video); a
// direct attempt the decoder rejects falls back to the HLS master at the same
// position (see engine.hook.ts).

import type { MediaItem } from '@kromatv/client/media';
import {
  audioTracksOf,
  canDecodeAudioCodec,
  canDirectPlay,
  decodableVideoCodecs,
  FMP4_COPY_CODECS,
  masterNeedsAac,
  type PlaybackCapabilities,
} from '@kromatv/core';
import { Platform } from 'react-native';
import { decodesAv1 } from '../../modules/video-decoders';

// AVPlayer: HEVC/H264 hardware decode, Dolby (AC3/EAC3) native, no VP9, no
// DTS/TrueHD. AV1 is A17 Pro and later only, so the table says no and
// `streamingCaps` asks the phone.
// VideoToolbox's H.264 block is 8-bit 4:2:0 only, whatever its HEVC block does
// with Main10, and a 10-bit stream handed to it plays black.
export const IOS_CAPS: PlaybackCapabilities = {
  hevc: true,
  hevc10bit: true,
  h264: true,
  h26410bit: false,
  av1: false,
  vp9: false,
  hdr: { hdr10: true, hdr10Plus: false, dolbyVision: true, hlg: true },
  audio: {
    aac: true,
    ac3: true,
    eac3: true,
    dts: false,
    truehd: false,
    flac: true,
    opus: false,
    mp3: true,
    vorbis: false,
  },
  source: 'unknown',
};

// ExoPlayer: wide container/codec demux; HEVC/VP9 hardware decode is
// ubiquitous on phones, AV1 is not (`streamingCaps` asks the phone). Dolby/DTS decoders are TV
// licenses phones usually lack, so surround masters transcode to AAC. Dolby
// Vision is per-device and nothing here can ask, so it claims support rather
// than forcing a transcode on a handset that would have decoded it.
export const ANDROID_CAPS: PlaybackCapabilities = {
  hevc: true,
  hevc10bit: true,
  h264: true,
  h26410bit: false,
  av1: false,
  vp9: true,
  hdr: { hdr10: true, hdr10Plus: true, dolbyVision: true, hlg: true },
  audio: {
    aac: true,
    ac3: false,
    eac3: false,
    dts: false,
    truehd: false,
    flac: true,
    opus: true,
    mp3: true,
    vorbis: true,
  },
  source: 'unknown',
};

export function mobileCaps(): PlaybackCapabilities {
  return Platform.OS === 'ios' ? IOS_CAPS : ANDROID_CAPS;
}

// What this phone plays from the server: its table, and AV1 where its chip has
// the decoder. A download keeps to the table, having no server to fall back to.
function streamingCaps(): PlaybackCapabilities {
  return { ...mobileCaps(), av1: decodesAv1() };
}

// Containers AVPlayer demuxes from a plain ranged URL (no MKV, ever).
const IOS_CONTAINERS = new Set(['mp4', 'mov', 'm4v', 'isom']);
// Containers ExoPlayer demuxes from a plain ranged URL.
const ANDROID_CONTAINERS = new Set(['mp4', 'mov', 'm4v', 'isom', 'mkv', 'webm', 'ts', 'm2ts']);

// Strict, unlike `canDecodeAudioCodec`: a codec the runtime does not name is
// not decodable, because an offline file has no master to fall back to.
function decodableAudioCodecs(caps: PlaybackCapabilities): Set<string> {
  return new Set(Object.entries(caps.audio).flatMap(([codec, ok]) => (ok ? [codec] : [])));
}

export interface SourceDecision {
  direct: boolean;
  aacMaster: boolean;
}

/** The `?copy=` set for `/download`: codecs this runtime decodes natively AND
 * ffmpeg can stream-copy into fMP4. The rest transcode to stereo AAC
 * server-side, since offline playback has no fallback for an unplayable track. */
export function downloadCopyCodecs(): string[] {
  const caps = mobileCaps();
  const decodable = decodableAudioCodecs(caps);
  return [...FMP4_COPY_CODECS].filter((codec) => decodable.has(codec));
}

/** The `?video=` set every phone on this runtime declares: what it draws, which
 * for H.264 stops at 8 bits. A source outside the set is re-encoded to H.264
 * server-side rather than copied into a black picture, and offline that is the
 * only chance to get it right: a download has no master to fall back to (AV1 on
 * a pre-A17 iPhone played as audio under a black frame). */
export function mobileVideoCodecs(): string[] {
  return decodableVideoCodecs(mobileCaps());
}

/** The `?video=` set THIS phone declares on a master: {@link mobileVideoCodecs},
 * and AV1 where its own chip decodes it. */
export function streamingVideoCodecs(): string[] {
  return decodableVideoCodecs(streamingCaps());
}

/** Whether the ORIGINAL file can be downloaded raw (byte-identical, zero
 * server work) and still play FULLY offline. Stricter than {@link decideSource}
 * because offline has no master fallback. On iOS a multi-audio file still goes
 * through the remux: AVFoundation only exposes local audio selection for
 * alternate-grouped tracks, which files in the wild do not guarantee. */
export function canRawDownload(item: MediaItem): boolean {
  const caps = mobileCaps();
  const containers = Platform.OS === 'ios' ? IOS_CONTAINERS : ANDROID_CONTAINERS;
  if (!containers.has((item.container ?? '').toLowerCase())) {
    return false;
  }
  if (!canDirectPlay(item, caps).canDirectPlay) {
    return false;
  }
  const tracks = audioTracksOf(item);
  if (tracks.length === 0) {
    return false;
  }
  if (Platform.OS === 'ios' && tracks.length > 1) {
    return false;
  }
  return tracks.every((t) => !!t.codec && decodableAudioCodecs(caps).has(t.codec));
}

export function decideSource(item: MediaItem): SourceDecision {
  const caps = streamingCaps();
  const containers = Platform.OS === 'ios' ? IOS_CONTAINERS : ANDROID_CONTAINERS;
  const container = (item.container ?? '').toLowerCase();
  const aacMaster = masterNeedsAac(item, caps);
  if (!containers.has(container)) {
    return { direct: false, aacMaster };
  }
  if (!canDirectPlay(item, caps).canDirectPlay) {
    return { direct: false, aacMaster };
  }
  const tracks = audioTracksOf(item);
  if (Platform.OS === 'ios') {
    // AVPlayer offers no in-place audio selection on plain MP4s, so only a
    // single-audio file whose track decodes natively goes direct.
    if (tracks.length !== 1) {
      return { direct: false, aacMaster };
    }
    const def = tracks.find((t) => t.default) ?? tracks[0];
    if (!canDecodeAudioCodec(def?.codec, caps)) {
      return { direct: false, aacMaster };
    }
    return { direct: true, aacMaster };
  }
  // ExoPlayer: optimistic direct for any demuxable container whose video
  // decodes; an undecodable audio track hits the error fallback into the
  // AAC master.
  return { direct: true, aacMaster };
}
