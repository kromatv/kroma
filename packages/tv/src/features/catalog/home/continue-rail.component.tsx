import type { ContinueItem } from '@kromatv/client/media';
import { useT } from '@kromatv/ui';
import { MediaCard, Rail } from '@kromatv/ui/kit';
import { HomeRow } from '#tv/features/catalog/home/home-row.component';
import { ROW_TILE, TILE_ART_W } from '#tv/features/catalog/home/tile-metrics';
import { useResumeTile } from '#tv/features/catalog/home/use-resume-tile.hook';
import type { HeldTitle } from '#tv/features/catalog/title-menu.hook';

interface ContinueRailProps {
  items: readonly ContinueItem[];
  onHold: (title: HeldTitle) => void;
}

/** The titles the viewer is part way through; OK resumes one where it stopped. */
export function ContinueRail({ items, onHold }: Readonly<ContinueRailProps>) {
  const t = useT();
  const tileOf = useResumeTile(onHold);

  return (
    <HomeRow title={t('content.continueWatching')}>
      <Rail.List {...ROW_TILE}>
        {items.map((entry) => {
          const { art, detail, ...tile } = tileOf(entry);
          return (
            <MediaCard
              key={entry.item.id}
              {...tile}
              overline={detail ?? t('content.film')}
              art={art(TILE_ART_W)}
            />
          );
        })}
      </Rail.List>
    </HomeRow>
  );
}
