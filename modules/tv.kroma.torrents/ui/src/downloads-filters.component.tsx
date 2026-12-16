import { useT } from '@kromatv/module-sdk';
import type { IconName } from '@kromatv/ui/kit';
import {
  Box,
  Button,
  Drawer,
  Field,
  Icon,
  Row,
  Select,
  Text,
  useBreakpoint,
} from '@kromatv/ui/kit';
import { type ReactNode, useMemo, useState } from 'react';
import type { DownloadClientView, DownloadQuery, DownloadStatsView } from './schemas';

interface FilterOption {
  value: string;
  label: string;
  icon: IconName;
  note?: string;
}

const GROUPS = [
  { value: 'active', icon: 'download' },
  { value: 'done', icon: 'circle-check' },
  { value: 'failed', icon: 'alert-triangle' },
] as const satisfies readonly { value: string; icon: IconName }[];

const GROUP_STATUSES: Record<string, readonly string[]> = {
  active: ['queued', 'downloading', 'seeding', 'paused'],
  done: ['completed', 'imported'],
  failed: ['failed', 'removed'],
};

const KINDS = [
  { value: 'movie', icon: 'movie' },
  { value: 'season', icon: 'stack' },
  { value: 'episode', icon: 'device-tv' },
] as const satisfies readonly { value: string; icon: IconName }[];

const SEPARATOR = ',';
const ALL = 'all';

type Placement = 'inline' | 'sheet';

function selected(value: string | undefined): string[] {
  return value ? value.split(SEPARATOR).filter(Boolean) : [];
}

function joined(values: readonly string[]): string | undefined {
  return values.length > 0 ? values.join(SEPARATOR) : undefined;
}

function countFor(group: string, byStatus: Record<string, number>): number {
  return (GROUP_STATUSES[group] ?? []).reduce((sum, status) => sum + (byStatus[status] ?? 0), 0);
}

interface FilterSelectProps {
  label: string;
  all: string;
  value: string | undefined;
  options: readonly FilterOption[];
  onValueChange: (next: string | undefined) => void;
  placement: Placement;
}

function FilterSelect(props: Readonly<FilterSelectProps>) {
  const { label, all, options, onValueChange } = props;
  const picked = useMemo(() => selected(props.value), [props.value]);
  return (
    <Select.Root
      multiple
      label={label}
      placeholder={label}
      value={picked}
      onValueChange={(next, { item }) =>
        onValueChange(
          options.some((option) => option.value === item.value) ? joined(next) : undefined,
        )
      }
    >
      <Select.Trigger size="sm" block={props.placement === 'sheet'} />
      {/* Written out of the parts so it carries no checkbox: it is the row that
          undoes the others, and a box that never ticks would say otherwise. */}
      <Select.Item value={ALL} label={all}>
        <Icon name="list" size={18} color="textMuted" />
        <Text variant="body" color="textMuted">
          {all}
        </Text>
      </Select.Item>
      {options.map((option) => (
        <Select.Item key={option.value} value={option.value} icon={option.icon} note={option.note}>
          {option.label}
        </Select.Item>
      ))}
    </Select.Root>
  );
}

function Labelled({
  label,
  placement,
  children,
}: Readonly<{ label: string; placement: Placement; children: ReactNode }>) {
  if (placement === 'inline') {
    return children;
  }
  return (
    <Box gap={8}>
      <Text variant="overline" color="textDim">
        {label}
      </Text>
      {children}
    </Box>
  );
}

interface DownloadFiltersProps {
  query: DownloadQuery;
  onQueryChange: (next: DownloadQuery) => void;
  stats: DownloadStatsView;
  clients: readonly DownloadClientView[];
  search: string;
  onSearchChange: (next: string) => void;
}

interface SelectsProps {
  filters: DownloadFiltersProps;
  placement: Placement;
}

function StatusSelect({ filters, placement }: Readonly<SelectsProps>) {
  const t = useT();
  const { query, onQueryChange, stats } = filters;
  return (
    <Labelled label={t('downloads.filterStatus')} placement={placement}>
      <FilterSelect
        label={t('downloads.filterStatus')}
        all={t('downloads.group.all')}
        value={query.status}
        options={GROUPS.map(({ value, icon }) => ({
          value,
          icon,
          label: t(`downloads.group.${value}`),
          note: String(countFor(value, stats.byStatus)),
        }))}
        onValueChange={(status) => onQueryChange({ ...query, status, page: 1 })}
        placement={placement}
      />
    </Labelled>
  );
}

function KindSelect({ filters, placement }: Readonly<SelectsProps>) {
  const t = useT();
  const { query, onQueryChange } = filters;
  return (
    <Labelled label={t('downloads.filterKind')} placement={placement}>
      <FilterSelect
        label={t('downloads.filterKind')}
        all={t('downloads.kind.all')}
        value={query.kind}
        options={KINDS.map(({ value, icon }) => ({
          value,
          icon,
          label: t(`downloads.kind.${value}`),
        }))}
        onValueChange={(kind) => onQueryChange({ ...query, kind, page: 1 })}
        placement={placement}
      />
    </Labelled>
  );
}

function ClientSelect({ filters, placement }: Readonly<SelectsProps>) {
  const t = useT();
  const { query, onQueryChange, clients } = filters;
  if (clients.length < 2) {
    return null;
  }
  return (
    <Labelled label={t('downloads.filterClient')} placement={placement}>
      <FilterSelect
        label={t('downloads.filterClient')}
        all={t('downloads.client.all')}
        value={query.clientId}
        options={clients.map((client) => ({
          value: client.id,
          icon: 'server',
          label: client.name,
        }))}
        onValueChange={(clientId) => onQueryChange({ ...query, clientId, page: 1 })}
        placement={placement}
      />
    </Labelled>
  );
}

function Selects(props: Readonly<SelectsProps>) {
  return (
    <>
      <StatusSelect {...props} />
      <KindSelect {...props} />
      <ClientSelect {...props} />
    </>
  );
}

function picks(query: DownloadQuery): number {
  return [query.status, query.kind, query.clientId].filter(Boolean).length;
}

interface SheetFooterProps {
  active: number;
  onReset: () => void;
  onClose: () => void;
}

function SheetActions({ active, onReset, onClose }: Readonly<SheetFooterProps>) {
  const t = useT();
  return (
    <Row gap={12}>
      <Button
        variant="glass"
        label={t('downloads.clearFilters')}
        disabled={active === 0}
        onPress={onReset}
      />
      <Box grow={1}>
        <Button block label={t('common.close')} onPress={onClose} />
      </Box>
    </Row>
  );
}

function FilterSheet({ filters }: Readonly<{ filters: DownloadFiltersProps }>) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const active = picks(filters.query);
  const close = () => setOpen(false);
  const reset = () => filters.onQueryChange({ q: filters.query.q, page: 1 });
  return (
    <>
      <Button
        variant="glass"
        size="sm"
        icon="adjustments-horizontal"
        label={active > 0 ? t('downloads.filtersOn', { amount: active }) : t('downloads.filters')}
        onPress={() => setOpen(true)}
      />
      <Drawer.Root open={open} onClose={close} side="bottom" title={t('downloads.filters')}>
        <Box gap={18}>
          <Selects filters={filters} placement="sheet" />
        </Box>
        <Drawer.Footer>
          <SheetActions active={active} onReset={reset} onClose={close} />
        </Drawer.Footer>
      </Drawer.Root>
    </>
  );
}

function ClearAll({ filters }: Readonly<{ filters: DownloadFiltersProps }>) {
  const t = useT();
  const { query, search, onSearchChange, onQueryChange } = filters;
  if (picks(query) === 0 && !search.trim()) {
    return null;
  }
  return (
    <Button
      variant="ghost"
      size="sm"
      icon="x"
      label={t('downloads.clearFilters')}
      onPress={() => {
        onSearchChange('');
        onQueryChange({ page: 1 });
      }}
    />
  );
}

/** The queue's filter bar: the search and every filter in one row from the
 *  `md` width up; on a phone, the search beside one button that opens the
 *  filters in a sheet. Changing anything resets to the first page, because
 *  page 4 of a different filter is a different list. */
export function DownloadFilters(props: Readonly<DownloadFiltersProps>) {
  const t = useT();
  const phone = useBreakpoint() === 'base';
  return (
    <Row wrap={!phone} gap={10} align="center" mb={14}>
      <Field.Root
        label={t('downloads.searchLabel')}
        hideLabel
        flex
        minW={phone ? 0 : 240}
        size="sm"
        value={props.search}
        onValueChange={props.onSearchChange}
      >
        <Field.Input icon="search" placeholder={t('downloads.searchPlaceholder')} />
      </Field.Root>
      {phone ? <FilterSheet filters={props} /> : <Selects filters={props} placement="inline" />}
      {phone ? null : <ClearAll filters={props} />}
    </Row>
  );
}
