import type { MediaItem } from '@kromatv/client/media';
import type { PlaybackMode } from '@kromatv/client/playback';
import { audioSupport } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import type { MovieView } from '#web/shared/lib/connection/api';

type ArtOf = (item: MediaItem) => string | null;

/** A title's wide picture, or its poster when it has none. */
export function wideArt(
  artwork: Readonly<{ backdropFor: ArtOf; posterFor: ArtOf }>,
  item: MediaItem,
): string | null {
  return artwork.backdropFor(item) ?? artwork.posterFor(item);
}

/** The words for a film whose sound this browser cannot decode, which only
 * matters while the file is played as it is. */
export function soundWarning(t: Translate, item: MovieView, mode: PlaybackMode): string | null {
  const { canPlay, messageKey, messageVars } = audioSupport(item);
  if (canPlay || mode !== 'direct' || !messageKey) {
    return null;
  }
  return t(messageKey, messageVars);
}

export interface Intro {
  endSec: number;
  playing: boolean;
}

/** The intro of a title, and whether `sec` is inside it. Null without one. */
export function introAt(markers: MovieView['markers'], sec: number): Intro | null {
  const intro = markers?.find((marker) => marker.kind === 'intro');
  if (!intro) {
    return null;
  }
  const ms = sec * 1000;
  return { endSec: intro.endMs / 1000, playing: ms >= intro.startMs && ms < intro.endMs };
}

const NEXT_READY_SEC = 30;

/** Whether a title at the second `cur` is so near its credits, or its end where
 * it has none, that what plays next should get ready. */
export function isNearEnd(
  markers: MovieView['markers'],
  { cur, dur }: Readonly<{ cur: number; dur: number }>,
): boolean {
  const credits = markers?.find((marker) => marker.kind === 'credits');
  const end = credits ? credits.startMs / 1000 : dur;
  return end > 0 && cur >= end - NEXT_READY_SEC;
}

export interface NextTitle {
  title: string;
  subtitle: string | undefined;
  posterUrl: string | null;
}

/** What plays next, as the credits offer it: an episode by its own title and its
 * number. */
export function nextTitle(next: MediaItem, posterUrl: string | null): NextTitle {
  const { title, episodeTitle, season, episode } = next;
  const numbered = season != null && episode != null;
  return {
    title: episodeTitle ?? title,
    subtitle: numbered ? `S${season} E${episode}` : undefined,
    posterUrl,
  };
}
