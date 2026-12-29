import { Box, styles } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { contentWidth, useGutters, useIsWide } from '#mobile/lib/layout';
import { spacing } from '#mobile/lib/theme';

/** A series page's body: `episodes` beside `info` on a wide page, else edge to
 *  edge under it. */
export function ShowColumns({
  info,
  episodes,
}: Readonly<{ info: ReactNode; episodes: ReactNode }>) {
  const gutters = useGutters();
  if (useIsWide()) {
    return (
      <Box style={[s.split, gutters.style]}>
        <Box style={s.info}>{info}</Box>
        <Box style={s.episodes}>
          <Box style={s.list}>{episodes}</Box>
        </Box>
      </Box>
    );
  }
  return (
    <>
      <Box style={[s.stacked, gutters.style]}>{info}</Box>
      {episodes}
    </>
  );
}

const s = styles({
  stacked: { gap: spacing.md, pt: spacing.md },
  split: { row: true, align: 'flex-start', gap: spacing.lg, pt: spacing.md },
  info: { flex: 2, gap: spacing.md, maxW: contentWidth.form },
  episodes: { flex: 3 },
  list: { maxW: contentWidth.list },
});
