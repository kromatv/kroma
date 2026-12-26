import { continueLabel } from '@kromatv/core';
import { useFormat } from '@kromatv/ui';
import { Box, ListRow, styles, Text } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';
import { type } from '#mobile/lib/theme';
import { DOT } from './dot';
import { MEDIA_INSET } from './row-room';
import { SavedRow } from './saved-row.component';
import type { Shelf } from './shelves';

function ShowLine({ show, entries }: Readonly<Shelf>) {
  const t = useT();
  const { bytes } = useFormat();
  const size = entries.reduce((sum, { sizeBytes }) => sum + sizeBytes, 0);
  const count = t('content.episodeCount', { count: entries.length });

  return (
    <Box style={s.show}>
      <Text style={s.name}>{show}</Text>
      <Text style={s.facts}>{`${count}${DOT}${bytes(size)}`}</Text>
    </Box>
  );
}

/** One card of what the phone holds: the episodes of a show under its name, or
 *  the titles that stand alone. */
export function SavedShelf({ shelf }: Readonly<{ shelf: Shelf }>) {
  const { show, entries } = shelf;

  return (
    <ListRow.Group divider={MEDIA_INSET}>
      {show ? <ShowLine {...shelf} /> : null}
      {entries.map((entry) => {
        const { episodeTitle, title } = entry.item;
        const name = show ? (episodeTitle ?? title) : continueLabel(entry.item).title;
        return <SavedRow key={entry.itemId} entry={entry} name={name} />;
      })}
    </ListRow.Group>
  );
}

const s = styles({
  show: { gap: 2, px: MEDIA_INSET, pt: 10, pb: 12 },
  name: { ...type.section },
  facts: { ...type.caption },
});
