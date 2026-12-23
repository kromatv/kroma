import type { AudioTrack, MediaFile, SubtitleTrack, VideoTrack } from '@kromatv/client/media';
import { channelLabel, codecLabel, langName } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';

const joined = (facts: readonly (string | null | undefined)[]) =>
  facts.filter(Boolean).join('  ·  ');

const frame = ({ width, height }: VideoTrack) => (width && height ? `${width}×${height}` : null);

export function videoLine(t: Translate, video: VideoTrack): string {
  const depth = video.bitDepth ? `${video.bitDepth} ${t('mediaInfo.bit')}` : null;
  return joined([codecLabel(video.codec), frame(video), video.hdr ? 'HDR' : null, depth]);
}

export function audioLine(t: Translate, track: AudioTrack): string {
  return joined([
    langName(t, track.language),
    codecLabel(track.codec),
    channelLabel(track.channels),
    track.title,
  ]);
}

export function subtitleLine(t: Translate, track: SubtitleTrack): string {
  return joined([langName(t, track.language), codecLabel(track.codec), track.title]);
}

/** The audio tracks of `file`, or its one `audio` where it was recorded before
 *  files listed them all. */
export function audioTracksIn({ audio, audioTracks }: MediaFile): AudioTrack[] {
  if (audioTracks.length > 0) {
    return audioTracks;
  }
  return audio ? [audio] : [];
}

/** The subtitle tracks of `file`, numbered in the order it holds them. */
export function subtitleTracksIn({ subtitles }: MediaFile): (SubtitleTrack & { index: number })[] {
  return subtitles.map((track, index) => ({ ...track, index }));
}
