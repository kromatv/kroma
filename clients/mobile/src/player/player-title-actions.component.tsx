import type { MediaItem, ShowId } from '@kromatv/client/media';
import { Box, Button, styles, useStyles } from '@kromatv/ui/kit';
import type { Href } from 'expo-router';
import { useDownloadAction } from '#mobile/components/download-action.hook';
import { useT } from '#mobile/lib/i18n';
import { spacing } from '#mobile/lib/theme';

/** The pills under the title of the portrait player: Download, and on an
 * episode the way to its series. Both need the server, so a downloaded file
 * playing offline shows neither. */
export function PlayerTitleActions({
  item,
  online,
  onLeave,
}: Readonly<{ item: MediaItem; online: boolean; onLeave(href: Href): void }>) {
  const s = useStyles(sDefinition);
  const download = useDownloadAction(item);
  const { showId } = item;
  if (!online) {
    return null;
  }
  return (
    <Box style={s.row}>
      <Button
        variant="outline"
        size="sm"
        icon={download.icon}
        label={download.label}
        onPress={download.onPress}
      />
      {showId ? <SeriesPill showId={showId} onLeave={onLeave} /> : null}
    </Box>
  );
}

function SeriesPill({ showId, onLeave }: Readonly<{ showId: ShowId; onLeave(href: Href): void }>) {
  const t = useT();
  return (
    <Button
      variant="outline"
      size="sm"
      icon="device-tv"
      label={t('content.openShow')}
      onPress={() => onLeave(`/show/${showId}`)}
    />
  );
}

const sDefinition = styles({
  row: { row: true, wrap: true, gap: spacing.sm },
});
