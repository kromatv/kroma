import type { MediaCard, MediaItem } from '@kromatv/client/media';
import { episodeTag } from '@kromatv/core';
import type { Translate } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import { Button } from '@kromatv/ui/kit';
import { useOpenShow } from '#tv/features/catalog/use-title-targets.hook';

type EpisodeFacts = Pick<MediaItem, 'showTitle' | 'season' | 'episode' | 'episodeEnd'>;

/** The line over a title page's name: "Film", or on an episode its series and
 * number, read from the full item once it has arrived. */
export function titleOverline(
  t: Translate,
  card: Pick<MediaCard, 'kind'>,
  full: EpisodeFacts | null,
): string {
  if (card.kind !== 'episode') {
    return t('content.film');
  }
  return full ? [full.showTitle, episodeTag(full)].filter(Boolean).join(' · ') : '';
}

/** On an episode's page, the wide button that opens its series. Draws nothing
 * on a film. */
export function SeriesButton({ item }: Readonly<{ item: Pick<MediaCard, 'showId'> }>) {
  const t = useT();
  const openShow = useOpenShow();
  const { showId } = item;
  if (!showId) {
    return null;
  }
  return (
    <Button
      size="tv"
      variant="glass"
      icon="device-tv"
      label={t('content.openShow')}
      onPress={() => openShow(showId)}
    />
  );
}
