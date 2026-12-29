import { entryId, wholeGroupsOf } from '@kromatv/core';
import { Box, FocusColumn, FocusRegion, gutter, RAIL_GAP, styles, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import type { SectionTitle } from './shape-props';

const ROWS = 2;

const s = styles({
  block: { px: gutter.tv, mt: 18, mb: 24, gap: 20 },
  reason: { mt: -10 },
  rows: { gap: RAIL_GAP },
  row: { row: true, gap: RAIL_GAP },
});

interface TileGridProps {
  title: string;
  reason?: string | null;
  entries: readonly SectionTitle[];
  /** How many tiles fill a row. */
  columns: number;
  renderTile: (entry: SectionTitle) => ReactNode;
}

/** Titles as tiles of one size on two rows, a row that would end short left out. */
export function TileGrid(props: Readonly<TileGridProps>) {
  const { title, reason, entries, columns, renderTile } = props;
  const rows = wholeGroupsOf(entries, columns).slice(0, ROWS);

  return (
    <Box style={s.block}>
      <Text variant="subheadingTv" accessibilityRole="header">
        {title}
      </Text>
      {reason ? (
        <Text variant="captionTv" color="textDim" style={s.reason}>
          {reason}
        </Text>
      ) : null}
      <FocusColumn grid style={s.rows}>
        {rows.map((row, at) => (
          // oxlint-disable-next-line react/no-array-index-key -- the index IS the identity here - it is the slot in the column.
          <FocusRegion key={at} style={s.row}>
            {row.map((entry) => (
              <Box key={entryId(entry)}>{renderTile(entry)}</Box>
            ))}
          </FocusRegion>
        ))}
      </FocusColumn>
    </Box>
  );
}
