import type { PlayerMarker } from '#ui/components/organisms/player/media-types';
import type { Chapter } from '#ui/components/organisms/player/types';

/**
 * The chapter model behind the progress bar (§1). Real chapter data passes
 * through normalized; with none, the bar is cut where the intro and credits
 * markers are, and with neither it degrades to a single continuous segment.
 */

/**
 * Sort, clamp and gap-fill raw chapter data into a clean, contiguous list.
 * Returns `[]` when there is nothing meaningful to segment (0/1 chapters), so
 * the bar renders as a plain progress bar.
 */
export function normalizeChapters(
  raw: readonly Chapter[] | null | undefined,
  durMs: number,
): Chapter[] {
  if (!raw || raw.length < 2 || durMs <= 0) {
    return [];
  }
  const sorted = raw
    .filter((c) => Number.isFinite(c.startMs) && c.startMs < durMs)
    .map((c) => ({ ...c, startMs: Math.max(0, Math.min(c.startMs, durMs)) }))
    .sort((a, b) => a.startMs - b.startMs);
  if (sorted.length < 2) {
    return [];
  }
  return sorted.map((c, i) => {
    const next = sorted[i + 1];
    return { ...c, endMs: next ? next.startMs : durMs, kind: c.kind ?? 'chapter' };
  });
}

/** What the bar draws: the file's own chapters, or the cuts its markers make. */
export interface ChapterTrack {
  chapters: Chapter[];
  /** The chapters are the file's own, so they are worth a list of their own. */
  fromFile: boolean;
}

const MIN_SEGMENT_MS = 1000;

const GENERIC_TITLE = /^[^\s!-@[-`{-~]*[\s._#-]*\d+$/;
const TIMESTAMP_TITLE = /^\d{1,2}(?::\d{2}){1,2}(?:[.,]\d+)?$/;

/** A chapter's own name, or `''` when the file names it only by its number or
 *  its start time, which the bar already says better. */
export function chapterTitle(title: string | null | undefined): string {
  const name = title?.trim() ?? '';
  return GENERIC_TITLE.test(name) || TIMESTAMP_TITLE.test(name) ? '' : name;
}

function markerAt(markers: readonly PlayerMarker[], ms: number): PlayerMarker['kind'] | 'chapter' {
  return markers.find((m) => ms >= m.startMs && ms < m.endMs)?.kind ?? 'chapter';
}

const midpoint = (c: Chapter) => (c.startMs + c.endMs) / 2;

function cutsFromMarkers(markers: readonly PlayerMarker[], durMs: number): Chapter[] {
  const cuts = [0, durMs, ...markers.flatMap((m) => [m.startMs, m.endMs])]
    .filter((ms) => ms >= 0 && ms <= durMs)
    .sort((a, b) => a - b);
  const segments: Chapter[] = [];
  for (const [at, startMs] of cuts.entries()) {
    const endMs = cuts[at + 1];
    if (endMs != null && endMs - startMs >= MIN_SEGMENT_MS) {
      const seg = { startMs, endMs, title: '' };
      segments.push({ ...seg, kind: markerAt(markers, midpoint(seg)) });
    }
  }
  return segments.length > 1 ? segments : [];
}

/**
 * The segments the bar draws. A file with two chapters or more keeps them, and
 * the one a marker covers is marked as the intro or the credits; a file with
 * none is cut where its markers start and end, so the intro and the credits are
 * still a place on the bar.
 */
export function chapterTrack(
  raw: readonly Chapter[] | null | undefined,
  markers: readonly PlayerMarker[] | null | undefined,
  durMs: number,
): ChapterTrack {
  const marks = markers ?? [];
  const own = normalizeChapters(raw, durMs);
  if (own.length > 0) {
    for (const c of own) {
      c.title = chapterTitle(c.title);
      c.kind = c.kind === 'chapter' ? markerAt(marks, midpoint(c)) : c.kind;
    }
    return { chapters: own, fromFile: true };
  }
  return { chapters: durMs > 0 ? cutsFromMarkers(marks, durMs) : [], fromFile: false };
}

/** What a chapter is called when the file gives it no name of its own. */
export interface ChapterNames {
  intro: string;
  credits: string;
  numbered: (n: number) => string;
}

/** The track's chapters, each titled as the viewer reads it: its own name, else
 *  the intro or the credits, else its number when the file cut it. A segment the
 *  markers cut that is neither stays unnamed. */
export function nameChapters(track: ChapterTrack, names: ChapterNames): Chapter[] {
  const fallback = (c: Chapter, n: number): string => {
    if (c.kind === 'intro' || c.kind === 'credits') {
      return names[c.kind];
    }
    return track.fromFile ? names.numbered(n) : '';
  };
  return track.chapters.map((c, i) => ({ ...c, title: c.title || fallback(c, i + 1) }));
}

/** Index of the chapter containing `posMs`, or -1 when there are no chapters. */
export function currentChapterIndex(chapters: readonly Chapter[], posMs: number): number {
  if (chapters.length === 0) {
    return -1;
  }
  for (let i = chapters.length - 1; i >= 0; i -= 1) {
    const ch = chapters[i];
    if (ch && posMs >= ch.startMs) {
      return i;
    }
  }
  return 0;
}

/** Convenience: the chapter object at `posMs`, or null. */
export function currentChapter(chapters: readonly Chapter[], posMs: number): Chapter | null {
  const i = currentChapterIndex(chapters, posMs);
  return i >= 0 ? (chapters[i] ?? null) : null;
}
