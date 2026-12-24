import type { CalendarEntry } from '@kromatv/client/requests';
import { datedDayLabel, episodeTag } from '@kromatv/core';
import { useLocale, useT } from '@kromatv/ui';
import { Box, styles, Text } from '@kromatv/ui/kit';

const s = styles({
  italic: { fontStyle: 'italic' },
  tag: { w: 62, shrink: 0, fontVariant: ['tabular-nums'] },
});

function AirDate({ airDate }: Readonly<{ airDate: string | null }>) {
  const t = useT();
  const locale = useLocale();
  if (!airDate) {
    return (
      <Text variant="meta" color="textMuted" lines={1} shrink={0} style={s.italic}>
        {t('requests.noDate')}
      </Text>
    );
  }
  return (
    <Text variant="meta" color="textDim" lines={1} shrink={0}>
      {datedDayLabel(airDate, locale)}
    </Text>
  );
}

/** The number, the name and the air date of an episode, in the columns of its row. */
export function EpisodeCells({ entry }: Readonly<{ entry: CalendarEntry }>) {
  return (
    <>
      <Text variant="meta" font="mono" color="textDim" style={s.tag}>
        {episodeTag(entry)}
      </Text>
      {entry.episodeTitle ? (
        <Text variant="meta" lines={1} flex minW={0}>
          {entry.episodeTitle}
        </Text>
      ) : (
        <Box flex minW={0} />
      )}
      <AirDate airDate={entry.airDate} />
    </>
  );
}
