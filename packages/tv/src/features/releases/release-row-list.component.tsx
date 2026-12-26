import { useT } from '@kromatv/ui';
import {
  FocusColumn,
  FocusScroll,
  type IconName,
  ListRow,
  styles,
  Text,
  TopFade,
} from '@kromatv/ui/kit';
import { type ReleaseRow, rowLabel } from '#tv/features/releases/release-rows';

export const ROW_ICON = {
  highlight: 'sparkles',
  fixed: 'check',
  owner: 'server',
} as const satisfies Record<ReleaseRow['kind'], IconName>;

const LIST_ROOM = 64;
const LIFT = 12;

const s = styles({
  frame: { flex: true, minH: 0, mt: 24 },
  list: { flex: true, mx: -LIFT },
  rows: { gap: 12, px: LIFT, pt: 12, pb: 64 },
});

interface ReleaseRowItemProps {
  row: ReleaseRow;
  at: number;
  picked: number;
  onPick: (at: number) => void;
  onReadOn: () => boolean;
}

function ReleaseRowItem({ row, at, picked, onPick, onReadOn }: Readonly<ReleaseRowItemProps>) {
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
      onPress={at === picked ? onReadOn : pick}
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

interface ReleaseRowListProps extends Omit<ReleaseRowItemProps, 'row' | 'at'> {
  rows: readonly ReleaseRow[];
}

/** Focusing a row is what picks it. OK on it, and Down on the last one, go on to
 * its text. */
export function ReleaseRowList({ rows, ...choice }: Readonly<ReleaseRowListProps>) {
  const { picked, onReadOn } = choice;
  const last = picked === rows.length - 1;
  return (
    <TopFade style={s.frame}>
      <FocusScroll reveal="nearest" offsetFromStart={LIST_ROOM} style={s.list}>
        <FocusColumn
          style={s.rows}
          onKey={(direction) => last && direction === 'down' && onReadOn()}
        >
          {rows.map((row, at) => (
            // oxlint-disable-next-line react/no-array-index-key -- a row is its slot, so the focused one outlives a change of version.
            <ReleaseRowItem key={at} row={row} at={at} {...choice} />
          ))}
        </FocusColumn>
      </FocusScroll>
    </TopFade>
  );
}
