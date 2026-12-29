import type { ContinueItem } from '@kromatv/client/media';
import { continueLabel, posterColors, watchedFraction } from '@kromatv/core';
import { usePlayTitle } from '#tv/features/catalog/full-item';
import { useClient } from '#tv/shared/navigation/router';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';

export interface ResumeTile {
  title: string;
  /** The season and the episode, for a show. */
  detail: string | null;
  tint: [string, string];
  progress: number;
  art: (width: number) => string | null;
  onPress: () => void;
  onLongPress: () => void;
}

/** What the tile of a title to resume says and does: OK goes on where it stopped, a held OK hands
 *  the title to `onHold`. */
export function useResumeTile(onHold: (title: HeldTitle) => void) {
  const { artwork } = useClient().media;
  const play = usePlayTitle();

  return (entry: ContinueItem): ResumeTile => {
    const { item } = entry;
    const progress = watchedFraction(entry);
    return {
      ...continueLabel(item),
      tint: posterColors(item.id),
      progress,
      art: (width) => artwork.backdropFor(item, width) ?? artwork.posterFor(item, width),
      onPress: () => play(item),
      onLongPress: () => onHold({ kind: 'resume', item, progress }),
    };
  };
}
