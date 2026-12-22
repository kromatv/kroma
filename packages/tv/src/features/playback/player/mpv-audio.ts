import type { AudioFilterMode } from '@kromatv/ui';

/** Whether an entry of mpv's `track-list` is an audio stream, which its own id
 *  then selects. */
export function isAudioTrack(track: unknown): track is { id: number } {
  return (
    typeof track === 'object' &&
    track !== null &&
    'type' in track &&
    track.type === 'audio' &&
    'id' in track &&
    typeof track.id === 'number'
  );
}

/** `af` chains tuned to match the Web Audio compressor in @kromatv/ui
 *  `audio-filter.ts`, so every engine sounds the same. `lavfi=[...]` is
 *  explicit so the bracket body is plain ffmpeg filter syntax on every mpv
 *  build. */
export const MPV_AF: Record<Exclude<AudioFilterMode, 'off'>, string> = {
  standard: 'lavfi=[acompressor=threshold=0.063:ratio=4:attack=10:release=250:knee=6:makeup=1.4]',
  night: 'lavfi=[acompressor=threshold=0.04:ratio=8:attack=4:release=250:knee=5,volume=0.9]',
  // Gain, not compression: the track is quiet rather than uneven.
  boost: 'lavfi=[volume=1.75]',
};
