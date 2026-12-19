import type { CastTrack } from '@kromatv/client/cast';
import type { MediaItem, SubtitleTrack } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import { audioTracksOf } from '../../hevc/audio-support';
import { audioTrackLabel, langName } from '../../i18n/lang-labels';
import { isTextSubtitle } from '../../subtitles/subtitles';

/** A subtitle of the title that a TV can draw, by its catalog index. */
export interface CastableSubtitle {
  index: number;
  track: SubtitleTrack;
}

/** The title's text subtitles. A picture subtitle (PGS, VobSub) has no WebVTT
 *  form, so the TV is never offered one. */
export function castableSubtitles(item: MediaItem): CastableSubtitle[] {
  return item.subtitles.flatMap((track, index) =>
    isTextSubtitle(track.codec) ? [{ index, track }] : [],
  );
}

/** The audio track a cast starts on: the file's default, else its first. */
export function startingAudioIndex(item: MediaItem): number {
  const tracks = audioTracksOf(item);
  return (tracks.find((track) => track.default) ?? tracks[0])?.index ?? 0;
}

/** The audio tracks a remote offers, numbered by catalog index as a KROMA TV
 *  numbers them. */
export function audioChoices(item: MediaItem, t: Translate): CastTrack[] {
  return audioTracksOf(item).map((track, i) => ({
    index: track.index,
    label: audioTrackLabel(t, track) ?? `#${i + 1}`,
  }));
}

/** What a subtitle is called on a remote and on the TV. */
export function subtitleLabel(t: Translate, track: SubtitleTrack): string {
  return langName(t, track.language) ?? track.title ?? t('player.langUnknown');
}

/** The subtitles a remote offers, numbered by catalog index. */
export function subtitleChoices(item: MediaItem, t: Translate): CastTrack[] {
  return castableSubtitles(item).map(({ index, track }) => ({
    index,
    label: subtitleLabel(t, track),
  }));
}

/** The id a side-loaded subtitle carries on the TV. */
export function textTrackId(subtitleIndex: number): number {
  return subtitleIndex + 1;
}
