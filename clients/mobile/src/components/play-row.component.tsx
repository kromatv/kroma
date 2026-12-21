import { WatchTogether } from '@kromatv/app';
import type { MediaItem } from '@kromatv/client/media';
import { Box, styles, useStyles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { OnlineOnly } from '#mobile/components/online-only.component';
import { spacing } from '#mobile/lib/theme';

/** A title page's Play, `children`, and beside it Watch together on `item`,
 *  the title as the server lists it: offered while that server answers,
 *  someone is signed in and it holds rooms. */
export function PlayRow({
  item,
  title,
  children,
}: Readonly<{ item: MediaItem | undefined; title: string; children: ReactNode }>) {
  const s = useStyles(sDefinition);
  return (
    <Box style={s.row}>
      <Box style={s.play}>{children}</Box>
      {item ? (
        <OnlineOnly>
          <WatchTogether item={item} title={title} />
        </OnlineOnly>
      ) : null}
    </Box>
  );
}

const sDefinition = styles({
  row: { row: true, align: 'center', gap: spacing.sm },
  play: { flex: true, minW: 0 },
});
