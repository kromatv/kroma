import type { MediaItem } from '@kromatv/client/media';
import { fileFacts } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { Box, DataField, styles } from '@kromatv/ui/kit';

const s = styles({ row: { row: true, gap: 64, minH: 72 }, fact: { shrink: 1, maxW: 560 } });

/** What the file a film plays offers, in words: its picture, its sound and its languages. Empty, at
 *  the same height, until the server tells of it. */
export function FilmFacts({ item }: Readonly<{ item: MediaItem | null }>) {
  const t = useT();

  return (
    <Box style={s.row}>
      {(item ? fileFacts(t, item) : []).map(({ label, value }) => (
        <Box key={label} style={s.fact}>
          <DataField.Root size="tv">
            <DataField.Label>{label}</DataField.Label>
            <DataField.Value lines={2}>{value}</DataField.Value>
          </DataField.Root>
        </Box>
      ))}
    </Box>
  );
}
