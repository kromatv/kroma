// Static playback capabilities of the two mobile runtimes, and the pure
// direct-vs-master source decision built on the shared @kromatv/core direct-play
// primitives (same model as the TV engines).
//
// iOS drives AVPlayer, Android drives ExoPlayer (both via expo-video); a
// direct attempt the decoder rejects falls back to the HLS master at the same
// position (see engine.hook.ts).

import type { AudioTrack, MediaItem } from '@kromatv/client/media';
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

// AVPlayer decodes AC3/EAC3, no VP9, no DTS/TrueHD, and AV1 from the A17 Pro on, which
// `streamingCaps` asks the phone. VideoToolbox's H.264 is 8-bit 4:2:0 only: a 10-bit stream plays
// black.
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

// ExoPlayer: phones usually lack the Dolby and DTS licenses, and AV1 varies, which `streamingCaps`
// asks the phone. Nothing here can ask about Dolby Vision, so it is claimed rather than transcoded
// for a handset that decodes it.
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

function streamingCaps(): PlaybackCapabilities {
  return { ...mobileCaps(), av1: decodesAv1() };
}

// AVPlayer demuxes no MKV, ever.
const IOS_CONTAINERS = new Set(['mp4', 'mov', 'm4v', 'isom']);
const ANDROID_CONTAINERS = new Set(['mp4', 'mov', 'm4v', 'isom', 'mkv', 'webm', 'ts', 'm2ts']);

// An offline file has no master to fall back to, so a codec the runtime does not name is out.
function decodableAudioCodecs(caps: PlaybackCapabilities): Set<string> {
  return new Set(Object.entries(caps.audio).flatMap(([codec, ok]) => (ok ? [codec] : [])));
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

/** Whether a downloaded film may go from H.264 to H.265 and back on its way. AVPlayer
 * follows the format each part of a track says, ExoPlayer reads one for all of it. */
export function playsMixedVideo(): boolean {
  return Platform.OS === 'ios';
}

/** The `?video=` set THIS phone declares on a master: {@link mobileVideoCodecs},
 * and AV1 where its own chip decodes it. */
export function streamingVideoCodecs(): string[] {
  return decodableVideoCodecs(streamingCaps());
}

function picturePlays(item: MediaItem, caps: PlaybackCapabilities): boolean {
  const containers = Platform.OS === 'ios' ? IOS_CONTAINERS : ANDROID_CONTAINERS;
  const container = (item.container ?? '').toLowerCase();
  return containers.has(container) && canDirectPlay(item, caps).canDirectPlay;
}

// AVPlayer offers no choice of audio on a plain MP4.
function offersItsAudio(tracks: readonly AudioTrack[]): boolean {
  return Platform.OS !== 'ios' || tracks.length === 1;
}

/** Whether the ORIGINAL file can be downloaded raw (byte-identical, zero
 * server work) and still play FULLY offline. Stricter than {@link opensAsFile}
 * because offline has no master fallback. On iOS a multi-audio file still goes
 * through the remux: AVFoundation only exposes local audio selection for
 * alternate-grouped tracks, which files in the wild do not guarantee. */
export function canRawDownload(item: MediaItem): boolean {
  const caps = mobileCaps();
  const tracks = audioTracksOf(item);
  if (tracks.length === 0 || !offersItsAudio(tracks) || !picturePlays(item, caps)) {
    return false;
  }
  const decodable = decodableAudioCodecs(caps);
  return tracks.every(({ codec }) => decodable.has(codec));
}

function audioPlaysDirectly(item: MediaItem, caps: PlaybackCapabilities): boolean {
  if (Platform.OS !== 'ios') {
    return true;
  }
  const tracks = audioTracksOf(item);
  return offersItsAudio(tracks) && canDecodeAudioCodec(tracks[0]?.codec, caps);
}

/** Whether this phone opens the original file as it is, and not the server's HLS
 * master. Android does whatever the audio, and falls back to an AAC master on one
 * it cannot decode. */
export function opensAsFile(item: MediaItem): boolean {
  const caps = streamingCaps();
  return picturePlays(item, caps) && audioPlaysDirectly(item, caps);
}

/** Whether the server's master has to carry the track at `audioIndex` as AAC for
 * this phone to play it. */
export function soundNeedsAac(item: MediaItem, audioIndex: number): boolean {
  return masterNeedsAac(item, mobileCaps(), audioIndex);
}
