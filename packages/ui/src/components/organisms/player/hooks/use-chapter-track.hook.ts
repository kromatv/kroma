import { useMemo } from 'react';
import { useT } from '#ui/services/i18n';
import { chapterTrack, nameChapters } from '../lib/chapters';
import type { PlayerMarker } from '../media-types';
import type { Chapter } from '../types';

/** What the bar draws and what the chapter list offers. */
export interface ChapterTrackView {
  chapters: Chapter[];
  /** The file's own chapters, or none: a bar cut only by its markers has no list. */
  listed: Chapter[];
}

const NOTHING_LISTED: Chapter[] = [];

/** The bar's chapters for a film `durSec` long, each titled in the viewer's
 *  language (see {@link chapterTrack} and {@link nameChapters}). */
export function useChapterTrack(
  raw: readonly Chapter[] | undefined,
  markers: readonly PlayerMarker[] | undefined,
  durSec: number,
): ChapterTrackView {
  const t = useT();
  return useMemo(() => {
    const track = chapterTrack(raw, markers, durSec * 1000);
    const chapters = nameChapters(track, {
      intro: t('player.chapterIntro'),
      credits: t('player.chapterCredits'),
      numbered: (n) => t('player.chapterNumber', { n }),
    });
    return { chapters, listed: track.fromFile ? chapters : NOTHING_LISTED };
  }, [raw, markers, durSec, t]);
}
