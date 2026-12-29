import type { MediaItem } from '@kromatv/client/media';
import { pictureBadge, qualityOf, smallerQualities } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { useCallback, useMemo } from 'react';
import type { Playback } from '#tv/features/playback/player/use-direct-playback.hook';

/** The pictures `item` can be watched in, its own first, and the one the viewer
 * picked. */
export function useEngineQuality(
  { pictureQuality, setPictureQuality }: Pick<Playback, 'pictureQuality' | 'setPictureQuality'>,
  item: MediaItem,
) {
  const t = useT();
  const qualities = useMemo(() => {
    const label = [t('player.qualityAuto'), pictureBadge(item.video)].filter(Boolean).join(' · ');
    const smaller = smallerQualities(item).map((id) => ({ id, label: id }));
    return [{ id: 'auto', label }, ...smaller];
  }, [item, t]);
  const setQuality = useCallback(
    (id: string) => setPictureQuality(qualityOf(item, id)),
    [item, setPictureQuality],
  );
  return { qualities, qualityId: pictureQuality, setQuality };
}
