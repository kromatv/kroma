import { useT } from '@kromatv/ui';
import { FocusColumn, type IconName, ListRow, styles, Text, useStyles } from '@kromatv/ui/kit';
import { type ReleaseRow, rowLabel } from '#tv/features/releases/release-rows';

export const ROW_ICON = {
  highlight: 'sparkles',
  fixed: 'check',
  owner: 'server',
} as const satisfies Record<ReleaseRow['kind'], IconName>;

const sDefinition = styles({ rows: { gap: 12, mt: 36 } });

interface ReleaseRowItemProps {
  row: ReleaseRow;
  at: number;
  picked: number;
  onPick: (at: number) => void;
}

function ReleaseRowItem({ row, at, picked, onPick }: Readonly<ReleaseRowItemProps>) {
  const t = useT();
  const pick = () => onPick(at);
  return (
    <ListRow.Root
      icon={ROW_ICON[row.kind]}
      autoFocus={at === 0}
      chevron={false}
      role="option"
      selected={at === picked}
      onFocus={pick}
      onPress={pick}
    >
      <ListRow.Label>{rowLabel(row, t)}</ListRow.Label>
      {row.kind === 'highlight' ? null : (
        <ListRow.Trailing>
          <Text variant="labelTv" color="accentText">
            {row.lines.length}
          </Text>
        </ListRow.Trailing>
      )}
    </ListRow.Root>
  );
}

interface ReleaseRowListProps extends Pick<ReleaseRowItemProps, 'picked' | 'onPick'> {
  rows: readonly ReleaseRow[];
}

/** Focusing a row is what picks it. */
export function ReleaseRowList({ rows, ...choice }: Readonly<ReleaseRowListProps>) {
  const s = useStyles(sDefinition);
  return (
    <FocusColumn style={s.rows}>
      {rows.map((row, at) => (
        // oxlint-disable-next-line react/no-array-index-key -- a row is its slot, so the focused one outlives a change of version.
        <ReleaseRowItem key={at} row={row} at={at} {...choice} />
      ))}
    </FocusColumn>
  );
}
