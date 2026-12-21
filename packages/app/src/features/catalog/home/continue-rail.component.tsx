import type { ContinueItem, ItemId } from '@kromatv/client/media';
import { continueLabel, watchedFraction } from '@kromatv/core';
import { usePageWidth } from '#app/shared/layout/page-width.hook';
import { useAppPlatform } from '#app/shared/platform/app-platform';
import { type LandscapeTile, landscapeWidth } from '#app/shared/layout/landscape-tile';
import { LandscapeRail } from './landscape-rail.component';

interface ContinueTilesProps {
  entries: readonly ContinueItem[];
  play: (id: ItemId) => void;
}

function ContinueTiles({ entries, play }: Readonly<ContinueTilesProps>) {
  const { client, imageUrl } = useAppPlatform();
  const artWidth = landscapeWidth(usePageWidth());
  const artOf = ({ item }: ContinueItem) =>
    client &&
    imageUrl(
      client.media.artwork.backdropFor(item, artWidth) ??
        client.media.artwork.posterFor(item, artWidth),
    );
  const tiles = entries.map((entry): LandscapeTile => ({
    key: entry.item.id,
    ...continueLabel(entry.item),
    art: artOf(entry),
    progress: watchedFraction(entry),
    onPress: () => play(entry.item.id),
    play: { id: entry.item.id },
    held: { kind: 'resume', item: entry.item },
  }));
  return <LandscapeRail tiles={tiles} />;
}

/** The titles the viewer left part way, on backdrops; a tile resumes its film or episode. */
export function ContinueRail({ entries }: Readonly<{ entries: readonly ContinueItem[] }>) {
  const { PlayPress } = useAppPlatform();
  return <PlayPress>{(play) => <ContinueTiles entries={entries} play={play} />}</PlayPress>;
}
