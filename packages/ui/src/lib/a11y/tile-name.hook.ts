import type { Translate } from '@kromatv/i18n';
import { useTDefault } from '#ui/services/i18n';

interface TileFacts {
  title: string;
  overline?: string;
  /** Resume position, 0..1, or null for a title nobody started. */
  progress: number | null;
  watched: boolean;
}

function seenOf({ progress, watched }: TileFacts, t: Translate): string | undefined {
  if (watched) {
    return t('content.watched');
  }
  return progress
    ? t('content.progressWatched', { percent: Math.round(progress * 100) })
    : undefined;
}

/** What a screen reader says of a title's tile: its words, then what its mark or its bar shows. */
export function useTileName(tile: Readonly<TileFacts>): string {
  const t = useTDefault();
  return [tile.title, tile.overline, seenOf(tile, t)].filter(Boolean).join(', ');
}
