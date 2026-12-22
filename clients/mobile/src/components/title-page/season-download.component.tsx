import type { MediaItem } from '@kromatv/client/media';
import { Box, Button, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { ProgressRing } from '#mobile/components/progress-ring.component';
import { type DownloadState, useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { type } from '#mobile/lib/theme';

const ACTIVE: ReadonlySet<DownloadState['status']> = new Set(['downloading', 'queued']);

function SeasonTransfer({ episodes, done }: Readonly<{ episodes: MediaItem[]; done: number }>) {
  const t = useT();
  const { stateFor, start, cancel } = useDownloads();
  const active = episodes.filter(({ id }) => ACTIVE.has(stateFor(id).status));
  if (active.length > 0) {
    return (
      <Button
        variant="ghost"
        size="sm"
        hitSlop={8}
        label={`${done}/${episodes.length}`}
        onPress={() => active.forEach(({ id }) => cancel(id))}
      >
        <ProgressRing progress={-1} size={18} />
      </Button>
    );
  }
  return (
    <Button
      variant="ghost"
      size="sm"
      hitSlop={8}
      icon="download"
      label={t('offline.downloadSeason')}
      onPress={() => episodes.forEach((episode) => start(episode))}
    />
  );
}

/** Downloads a season: a press starts every episode, and while some transfer
 *  it counts those done and a press cancels the rest. */
export function SeasonDownload({ episodes }: Readonly<{ episodes: MediaItem[] }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const { stateFor } = useDownloads();
  const done = episodes.filter(({ id }) => stateFor(id).status === 'done').length;
  if (episodes.length === 0) {
    return null;
  }
  if (done < episodes.length) {
    return <SeasonTransfer episodes={episodes} done={done} />;
  }
  return (
    <Box style={s.done}>
      <Icon name="check" size={16} thickness={2.4} color="accentText" />
      <Text style={s.doneLabel}>{t('offline.downloaded')}</Text>
    </Box>
  );
}

const sDefinition = styles({
  done: { row: true, align: 'center', gap: 8 },
  doneLabel: { ...type.caption, color: 'accentText', fontWeight: '600' },
});
