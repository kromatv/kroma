import type { PerfFlag } from '@kromatv/client/performance';
import type { MessageKey } from '@kromatv/i18n';
import { useT } from '@kromatv/ui';
import {
  Box,
  Icon,
  IconButton,
  type IconName,
  ListRow,
  Row,
  Select,
  type SortColumn,
  Table,
  Text,
  useBreakpoint,
} from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { PerfFlags } from '#admin/features/performance/performance-flags.component';
import { PerfLink } from '#admin/features/performance/performance-link.component';
import type { PerfSearch } from '#admin/features/performance/performance-tabs';

type Direction = SortColumn['direction'];

interface Order {
  icon: IconName;
  label: MessageKey;
  flipped: Direction;
}

const ORDER = {
  asc: { icon: 'arrow-narrow-up', label: 'perf.sortAscending', flipped: 'desc' },
  desc: { icon: 'arrow-narrow-down', label: 'perf.sortDescending', flipped: 'asc' },
} as const satisfies Readonly<Record<Direction, Order>>;

interface SortChoice {
  column?: string;
  labelKey: MessageKey;
}

interface SortProps {
  columns: readonly SortChoice[];
  sort: readonly SortColumn[];
  onSortChange: (next: readonly SortColumn[]) => void;
}

interface ColumnSelectProps {
  columns: readonly SortChoice[];
  value: string;
  onPick: (column: string) => void;
}

function ColumnSelect({ columns, value, onPick }: Readonly<ColumnSelectProps>) {
  const t = useT();
  return (
    <Box grow={1} minW={0}>
      <Select.Root label={t('perf.sortBy')} value={value} onValueChange={onPick}>
        <Select.Trigger size="sm" block>
          <Icon name="arrows-sort" size={16} color="textDim" />
          <Select.Value />
        </Select.Trigger>
        {columns.map((one) =>
          one.column ? (
            <Select.Item key={one.column} value={one.column} label={t(one.labelKey)} />
          ) : null,
        )}
      </Select.Root>
    </Box>
  );
}

function leading(sort: readonly SortColumn[]): SortColumn {
  return sort[0] ?? { column: '', direction: 'desc' };
}

function SortPicker({ columns, sort, onSortChange }: Readonly<SortProps>) {
  const t = useT();
  const { column, direction } = leading(sort);
  const order = ORDER[direction];
  return (
    <Row gap={8} align="center">
      <ColumnSelect
        columns={columns}
        value={column}
        onPick={(next) => onSortChange([{ column: next, direction }])}
      />
      <IconButton
        variant="glass"
        control="sm"
        icon={order.icon}
        label={t(order.label)}
        onPress={() => onSortChange([{ column, direction: order.flipped }])}
      />
    </Row>
  );
}

/** A Performance table as a phone reads it: a select for the column the rows
 *  are ordered by and a button that turns the order around, over the rows. */
export function PerfList({ children, ...sorting }: Readonly<SortProps & { children: ReactNode }>) {
  return (
    <Box gap={12}>
      <SortPicker {...sorting} />
      <ListRow.Group>{children}</ListRow.Group>
    </Box>
  );
}

const NO_FLAGS: readonly PerfFlag[] = [];

interface PerfRowProps {
  open: PerfSearch;
  name: string;
  meta: string;
  flags?: readonly PerfFlag[];
  children: ReactNode;
}

function PerfItem({
  open,
  name,
  meta,
  flags = NO_FLAGS,
}: Readonly<Omit<PerfRowProps, 'children'>>) {
  return (
    <PerfLink open={open}>
      <ListRow.Root>
        <Text variant="label" font="mono" lines={2}>
          {name}
        </Text>
        <ListRow.Hint>{meta}</ListRow.Hint>
        {flags.length > 0 ? <PerfFlags flags={flags} /> : null}
      </ListRow.Root>
    </PerfLink>
  );
}

/** One measured row, opening `open`'s drawer when pressed. On a phone it is a
 *  list row: the `name` whole on up to two lines, the `meta` figures on a
 *  quieter one, then the `flags`; wider, it is a table row of the cells in
 *  `children`. */
export function PerfRow({ children, ...item }: Readonly<PerfRowProps>) {
  if (useBreakpoint() === 'base') {
    return <PerfItem {...item} />;
  }
  return (
    <PerfLink open={item.open}>
      <Table.Row>{children}</Table.Row>
    </PerfLink>
  );
}
