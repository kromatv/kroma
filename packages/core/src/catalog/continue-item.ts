import type { ContinueItem, MediaItem } from '@kromatv/client/media';
import type { Translate } from '@kromatv/i18n';
import { episodeTag, formatRuntime } from '../format/format';

/** What a title to resume is shown under: the show's or the film's name, and the episode's tag. */
export interface ContinueLabel {
  title: string;
  detail: string | null;
}

/** How much of a title the viewer has watched, 0..1: nothing where no duration is known. */
export function watchedFraction({ item, positionMs, durationMs }: ContinueItem): number {
  const total = durationMs ?? item.durationMs ?? 0;
  return total > 0 ? Math.min(Math.max(positionMs / total, 0), 1) : 0;
}

/** An episode under its show's title with its tag below it, a film under its own title. */
export function continueLabel(item: MediaItem): ContinueLabel {
  return {
    title: item.showTitle ?? item.metadata?.title ?? item.title,
    detail: episodeTag(item) || null,
  };
}

/** What is left to watch of a title, in ms. */
export const leftToWatch = ({ item, positionMs, durationMs }: ContinueItem): number =>
  Math.max(0, (durationMs ?? item.durationMs ?? 0) - positionMs);

/** What a title to resume says under its name: its episode, and the time left once it is started. */
export function resumeLine(t: Translate, entry: ContinueItem): string {
  const time = formatRuntime(t, leftToWatch(entry));
  const left = time && watchedFraction(entry) > 0 ? t('content.timeLeft', { time }) : time;
  return [continueLabel(entry.item).detail, left].filter(Boolean).join(' · ');
}

const STARTED_MS = 120_000;

function isStarted(entry: ContinueItem): boolean {
  if (entry.positionMs <= 0 || entry.positionMs >= STARTED_MS) {
    return true;
  }
  if (entry.item.kind === 'episode') {
    return false;
  }
  return entry.durationMs ? entry.positionMs / entry.durationMs >= 0.03 : false;
}

/** The entries a resume row outside the app may carry, in the order given,
 * after Google's Watch Next rules: a film counts as started past 3% or two
 * minutes, an episode past two minutes, and an entry at position 0 is the next
 * episode of a show being watched. A show appears once, as its first entry. */
export function watchNextEntries(items: readonly ContinueItem[]): ContinueItem[] {
  const shows = new Set<string>();
  return items.filter((entry) => {
    const show = entry.item.showId;
    if (!isStarted(entry) || (show && shows.has(show))) {
      return false;
    }
    if (show) {
      shows.add(show);
    }
    return true;
  });
}
