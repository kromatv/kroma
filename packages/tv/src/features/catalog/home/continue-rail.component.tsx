import type { ContinueItem } from '@kromatv/client/media';
import { continueLabel, posterColors, watchedFraction } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { MediaCard, Rail } from '@kromatv/ui/kit';
import { useClient } from '#tv/shared/navigation/router';
import { usePlayTitle } from '#tv/features/catalog/full-item';
import { HomeRow } from '#tv/features/catalog/home/home-row.component';
import { ROW_TILE, TILE_ART_W } from '#tv/features/catalog/home/tile-metrics';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';

interface ContinueTileProps {
  entry: ContinueItem;
  onHold: (title: HeldTitle) => void;
}

function ContinueTile({ entry, onHold }: Readonly<ContinueTileProps>) {
  const client = useClient();
  const play = usePlayTitle();
  const t = useT();
  const { item } = entry;
  const { title, detail } = continueLabel(item);
  const progress = watchedFraction(entry);

  return (
    <MediaCard
      title={title}
      overline={detail ?? t('content.film')}
      art={
        client.media.artwork.backdropFor(item, TILE_ART_W) ??
        client.media.artwork.posterFor(item, TILE_ART_W)
      }
      tint={posterColors(item.id)}
      progress={progress}
      onPress={() => play(item)}
      onLongPress={() => onHold({ kind: 'resume', item, progress })}
    />
  );
}

interface ContinueRailProps {
  items: readonly ContinueItem[];
  onHold: (title: HeldTitle) => void;
}

/** The titles the viewer is part way through; OK resumes one where it stopped. */
export function ContinueRail({ items, onHold }: Readonly<ContinueRailProps>) {
  const t = useT();

  return (
    <HomeRow title={t('content.continueWatching')}>
      <Rail.List {...ROW_TILE}>
        {items.map((entry) => (
          <ContinueTile key={entry.item.id} entry={entry} onHold={onHold} />
        ))}
      </Rail.List>
    </HomeRow>
  );
}
