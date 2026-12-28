import type { MediaItem } from '@kromatv/client/media';
import type { Href } from 'expo-router';
import { useDownloadAction } from '#mobile/components/download-action.hook';
import {
  MyListRound,
  RateRound,
  RoundAction,
  RoundRow,
} from '#mobile/components/secondary-actions.component';
import { useT } from '#mobile/lib/i18n';

function DownloadRound({ item }: Readonly<{ item: MediaItem }>) {
  const { offered, icon, label, progress, onPress } = useDownloadAction(item);
  return offered ? (
    <RoundAction icon={icon} label={label} progress={progress} onPress={onPress} />
  ) : null;
}

/** The rounds under the title of the portrait player, as on the title's page:
 * Download, My List, then a film's rating or the way to an episode's series.
 * All need the server, so a downloaded file playing offline shows none. */
export function PlayerTitleActions({
  item,
  online,
  onLeave,
}: Readonly<{ item: MediaItem; online: boolean; onLeave(href: Href): void }>) {
  const t = useT();
  const { id, showId } = item;
  if (!online) {
    return null;
  }
  return (
    <RoundRow>
      <DownloadRound item={item} />
      <MyListRound id={id} />
      {showId ? (
        <RoundAction
          icon="device-tv"
          label={t('content.openShow')}
          onPress={() => onLeave(`/show/${showId}`)}
        />
      ) : (
        <RateRound id={id} />
      )}
    </RoundRow>
  );
}
