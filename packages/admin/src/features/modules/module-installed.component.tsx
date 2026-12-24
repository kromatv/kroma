import type { StoreCatalog } from '@kromatv/client/modules';
import { moduleWords } from '@kromatv/core';
import { Table, type TableColumn } from '@kromatv/module-sdk';
import { useLocale, useT } from '@kromatv/ui';
import {
  Badge,
  Box,
  EmptyState,
  Icon,
  ListRow,
  Row,
  Switch,
  styles,
  Text,
  useBreakpoint,
  useStyles,
} from '@kromatv/ui/kit';
import { type AdminModule, canUpdate, matchesQuery } from '#admin/shared/module-api/module-api';
import { type ModuleToggle, useModuleToggle } from '#admin/features/modules/module-data.hook';
import { EmptyNote } from '#admin/shared/page/empty-note.component';
import { Flags, type FlagsProps, sourceKey } from '#admin/features/modules/module-flags';
import { ModuleIcon, useInstalledIcon } from '#admin/features/modules/module-icon.component';
import { isWithdrawn } from '#admin/features/modules/module-withdrawn';
import {
  InstalledModuleRow,
  type InstalledRowProps,
} from '#admin/features/modules/module-installed-row.component';
import { pointLabel } from '#admin/features/modules/module-points';

const COLUMNS: TableColumn[] = [{}, { width: 260, from: 'md' }, { width: 132 }, { width: 44 }];

const sDefinition = styles({ stateLabel: { flex: true, textAlign: 'end' } });

function Identity({ m, ...flags }: Readonly<FlagsProps>) {
  const t = useT();
  const { name } = moduleWords(m, useLocale());
  const source = sourceKey(m);
  return (
    <Table.Cell row align="center" gap={14}>
      <ModuleIcon src={useInstalledIcon(m.id)} size={36} />
      <Box minW={0} flex>
        <Row wrap gap={8}>
          <Text variant="label">{name}</Text>
          <Flags m={m} {...flags} />
        </Row>
        <Text variant="meta" color="textDim">
          {m.id} · v{m.version}
          {source ? ` · ${t(source)}` : ''}
        </Text>
      </Box>
    </Table.Cell>
  );
}

function StateCell({ m, toggler }: Readonly<{ m: AdminModule; toggler: ModuleToggle }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const { name } = moduleWords(m, useLocale());
  const stalled = m.enabled && m.hasSidecar && !m.running;
  const state = m.enabled ? 'admin.modulesEnabled' : 'admin.modulesDisabled';
  return (
    <Table.Cell row align="center" gap={8} justify="flex-end">
      <Text variant="meta" color={stalled ? 'danger' : 'textDim'} style={s.stateLabel}>
        {t(stalled ? 'admin.modulesNotRunning' : state)}
      </Text>
      <Switch
        checked={m.enabled}
        onCheckedChange={toggler.busy ? undefined : (v) => void toggler.toggle(v)}
        label={name}
      />
    </Table.Cell>
  );
}

function InstalledRow({ m, update, withdrawn, onOpen, onChanged }: Readonly<InstalledRowProps>) {
  const toggler = useModuleToggle(m.id, onChanged);
  return (
    <>
      <Table.Row onPress={onOpen}>
        <Identity m={m} update={update} withdrawn={withdrawn} />
        <Table.Cell row wrap align="center" gap={6} justify="flex-end">
          {(m.contributes ?? []).slice(0, 3).map((c) => (
            <Badge key={`${c.point}:${c.id ?? ''}`} tone="neutral">
              {pointLabel(c)}
            </Badge>
          ))}
        </Table.Cell>
        <StateCell m={m} toggler={toggler} />
        <Table.Cell row align="center" justify="flex-end">
          <Icon name="chevron-right" size={16} thickness={2.2} color="textDim" />
        </Table.Cell>
      </Table.Row>
      {toggler.error ? (
        <Box px={20} pb={12}>
          <Text variant="meta" color="danger">
            {toggler.error}
          </Text>
        </Box>
      ) : null}
    </>
  );
}

function NoneInstalled() {
  return (
    <EmptyNote
      icon="apps"
      title="admin.modulesInstalledEmpty"
      hint="admin.modulesInstalledEmptyHint"
    />
  );
}

/** Nothing matches the search `query`. */
export function NoMatch({ query }: Readonly<{ query: string }>) {
  const t = useT();
  return (
    <EmptyState.Root size="sm" icon="search">
      <EmptyState.Title>{t('admin.modulesEmptySearch', { query: query.trim() })}</EmptyState.Title>
    </EmptyState.Root>
  );
}

interface InstalledListProps {
  modules: AdminModule[] | null;
  catalog: StoreCatalog | null;
  query: string;
  onOpen: (id: string) => void;
  onChanged: () => void;
}

function updatesBy(catalog: StoreCatalog | null): Map<string, string> {
  const outdated = (catalog?.modules ?? []).filter(canUpdate);
  return new Map<string, string>(outdated.map((m) => [m.id, m.version]));
}

function InstalledRows({ rows }: Readonly<{ rows: readonly InstalledRowProps[] }>) {
  if (useBreakpoint() === 'base') {
    return (
      <ListRow.Group>
        {rows.map((row) => (
          <InstalledModuleRow key={row.m.id} {...row} />
        ))}
      </ListRow.Group>
    );
  }
  return (
    <Table.Root columns={COLUMNS}>
      {rows.map((row) => (
        <InstalledRow key={row.m.id} {...row} />
      ))}
    </Table.Root>
  );
}

/** One row per module this server holds, with its switch and the update the
 *  catalog offers; a row opens the module's page. */
export function InstalledList({
  modules,
  catalog,
  query,
  onOpen,
  onChanged,
}: Readonly<InstalledListProps>) {
  if (modules?.length === 0) {
    return <NoneInstalled />;
  }
  const shown = (modules ?? []).filter((m) => matchesQuery(m, query));
  if (modules && shown.length === 0) {
    return <NoMatch query={query} />;
  }
  const updates = updatesBy(catalog);
  return (
    <InstalledRows
      rows={shown.map((m) => ({
        m,
        update: updates.get(m.id),
        withdrawn: isWithdrawn(m, catalog),
        onOpen: () => onOpen(m.id),
        onChanged,
      }))}
    />
  );
}
