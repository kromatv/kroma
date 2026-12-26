import type { MediaItem } from '@kromatv/client/media';
import { isTextSubtitle, langBase } from '@kromatv/core';

/** Which of the player's own subtitle tracks stands for the subtitle on
 *  screen: the `position`th of `of` tracks, in `language`. */
export interface NativeSubtitle {
  position: number;
  of: number;
  language: string | null;
}

/** The track the system draws for `wanted`: by position when the player lists
 *  as many tracks as expected, else the first in the same language. */
export function nativeTrack<T extends { language?: string | null }>(
  tracks: readonly T[],
  wanted: NativeSubtitle | null,
): T | null {
  if (!wanted) {
    return null;
  }
  const language = langBase(wanted.language);
  const stands =
    tracks.length === wanted.of
      ? (_: T, at: number) => at === wanted.position
      : (track: T) => language !== null && langBase(track.language) === language;
  return tracks.find(stands) ?? null;
}

/** The title being played: its subtitles, and the file it plays from when it
 *  was downloaded. */
export interface PlayedTitle {
  subtitles: MediaItem['subtitles'];
  localUri?: string;
}

/** The track the system draws in picture in picture for subtitle `active`:
 *  the one a downloaded file carries, else the stream's rendition of `streamed`. */
export function pipSubtitle(
  played: PlayedTitle,
  active: number | null,
  streamed: string | null,
): NativeSubtitle | null {
  return played.localUri ? carriedSubtitle(played.subtitles, active) : streamedSubtitle(streamed);
}

/** The streamed title's one subtitle rendition, when the stream carries
 *  `source`. */
export function streamedSubtitle(source: string | null): NativeSubtitle | null {
  return source === null ? null : { position: 0, of: 1, language: null };
}

/** The track a downloaded file carries for subtitle `active`: the server
 *  writes every text subtitle of the title, in the order the title lists them. */
export function carriedSubtitle(
  subtitles: MediaItem['subtitles'],
  active: number | null,
): NativeSubtitle | null {
  const carried = subtitles.flatMap((track, index) =>
    isTextSubtitle(track.codec) ? [{ index, language: track.language }] : [],
  );
  const position = carried.findIndex((track) => track.index === active);
  const found = carried[position];
  if (!found) {
    return null;
  }
  return { position, of: carried.length, language: found.language };
}
