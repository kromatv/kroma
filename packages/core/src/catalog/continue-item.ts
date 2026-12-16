import type { ContinueItem, MediaItem } from '@kromatv/client/media';
import { episodeTag } from '../format/format';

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
