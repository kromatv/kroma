import type { LibraryTitle } from '@kromatv/client/monitoring';
import { datedDayLabel } from '@kromatv/core';
import { ModuleSlot } from '@kromatv/module-sdk';
import { useFormat, useLocale, useT } from '@kromatv/ui';
import { Badge, Box, CheckboxFace, Focusable, Progress, Row, styles, Text } from '@kromatv/ui/kit';
import type { ReactNode } from 'react';
import { AdminLink } from '#admin/shared/platform/admin-platform';
import { KindPill } from '#admin/shared/pills/kind-pill.component';
import { heldRatio } from '#admin/shared/monitoring/monitoring-index-model';
import { FollowToggle } from '#admin/features/monitoring/monitoring-follow-toggle.component';
import { airStatusKey, titleStanding } from '#admin/features/monitoring/monitoring-model';
import { PosterArt } from '#admin/shared/titles/poster-art.component';

export const POSTER_W = 44;

export const COLUMN_GAP = 16;

export const COLUMN = {
  status: 128,
  held: 150,
  missing: 104,
  size: 84,
  airing: 110,
  search: 92,
  follow: 60,
} as const;

export interface RowColumns {
  counts: boolean;
  extras: boolean;
  airing: boolean;
  search: boolean;
}

const CHECKBOX = 'checkbox';

const s = styles({
  row: { row: true, align: 'center', gap: 16, flex: true, minW: 0, px: 16, py: 12 },
});

interface RowProps {
  row: LibraryTitle;
  columns: RowColumns;
  selecting: boolean;
  selected: boolean;
  onSelect: (row: LibraryTitle) => void;
}

interface LibraryRowProps extends RowProps {
  saving: boolean;
  onFollow: (row: LibraryTitle, monitored: boolean) => void;
}

function FollowCell({
  row,
  saving,
  onFollow,
}: Readonly<Pick<LibraryRowProps, 'row' | 'saving' | 'onFollow'>>) {
  const t = useT();
  const unmatched = row.tmdbId === null;
  return (
    <Box w={COLUMN.follow} shrink={0} align="center" pe={8}>
      <FollowToggle
        state={row.monitored ? 'on' : 'off'}
        name={row.title}
        busy={saving}
        disabled={unmatched}
        reason={unmatched ? t('monitoring.noTmdbMatch') : undefined}
        onToggle={(next) => onFollow(row, next)}
      />
    </Box>
  );
}

function SearchCell({ row }: Readonly<{ row: LibraryTitle }>) {
  return (
    <Box w={COLUMN.search} shrink={0} align="flex-end">
      {row.tmdbId === null ? null : (
        <ModuleSlot
          name="monitoring.search"
          kind={row.kind}
          tmdbId={row.tmdbId}
          title={row.title}
          season={null}
          episode={null}
          compact
        />
      )}
    </Box>
  );
}

export function LibraryRow({ saving, onFollow, ...body }: Readonly<LibraryRowProps>) {
  return (
    <Row align="center" gap={COLUMN_GAP} minW={0} flex self="stretch">
      <RowBody {...body} />
      {body.columns.search ? <SearchCell row={body.row} /> : null}
      <FollowCell row={body.row} saving={saving} onFollow={onFollow} />
    </Row>
  );
}

function SelectableBody({
  row,
  selected,
  onSelect,
  children,
}: Readonly<Pick<RowProps, 'row' | 'selected' | 'onSelect'> & { children: ReactNode }>) {
  return (
    <Focusable
      role={CHECKBOX}
      checked={selected}
      disabled={row.tmdbId === null}
      label={row.title}
      onPress={() => onSelect(row)}
      style={s.row}
    >
      <CheckboxFace checked={selected} />
      {children}
    </Focusable>
  );
}

function RowBody({ row, columns, selecting, selected, onSelect }: Readonly<RowProps>) {
  const facts = <Facts row={row} columns={columns} />;
  if (selecting) {
    return (
      <SelectableBody row={row} selected={selected} onSelect={onSelect}>
        {facts}
      </SelectableBody>
    );
  }
  if (row.tmdbId === null) {
    return (
      <Box flex minW={0} px={16} py={12}>
        {facts}
      </Box>
    );
  }
  return (
    <AdminLink
      to="/admin/monitoring/$kind/$tmdbId"
      params={{ kind: row.kind, tmdbId: String(row.tmdbId) }}
    >
      <Focusable label={row.title} style={s.row}>
        {facts}
      </Focusable>
    </AdminLink>
  );
}

function Facts({ row, columns }: Readonly<{ row: LibraryTitle; columns: RowColumns }>) {
  return (
    <Row align="center" gap={COLUMN_GAP} minW={0} flex>
      <PosterArt url={row.posterUrl} title={row.title} w={POSTER_W} h={66} radius="sm" />
      <TitleCell row={row} columns={columns} />
      {columns.counts ? <StatusCell row={row} /> : null}
      {columns.counts ? <HeldCell row={row} /> : null}
      {columns.counts ? <MissingCell row={row} /> : null}
      {columns.extras ? <SizeCell row={row} /> : null}
      {columns.airing ? <AiringCell row={row} /> : null}
    </Row>
  );
}

function TitleCell({ row, columns }: Readonly<{ row: LibraryTitle; columns: RowColumns }>) {
  return (
    <Box flex minW={0} gap={4}>
      <Text variant="label" lines={1} minW={0}>
        {row.title}
      </Text>
      <Row gap={8} align="center" wrap minW={0}>
        <KindPill kind={row.kind} />
        {row.year ? (
          <Text variant="meta" color="textDim">
            {String(row.year)}
          </Text>
        ) : null}
        {columns.counts ? null : <MissingBadge row={row} />}
      </Row>
    </Box>
  );
}

function MetaCell({ w, end, children }: Readonly<{ w: number; end?: boolean; children: string }>) {
  return (
    <Box w={w} shrink={0} align={end ? 'flex-end' : undefined}>
      <Text variant="meta" color="textMuted" lines={1}>
        {children}
      </Text>
    </Box>
  );
}

function StatusCell({ row }: Readonly<{ row: LibraryTitle }>) {
  const t = useT();
  const status = airStatusKey(row.airStatus);
  return <MetaCell w={COLUMN.status}>{status ? t(status) : (row.airStatus ?? '')}</MetaCell>;
}

function HeldCell({ row }: Readonly<{ row: LibraryTitle }>) {
  const t = useT();
  const ratio = heldRatio(row);
  if (ratio === null) {
    const movie = row.onDisk > 0 ? 'monitoring.st.available' : 'monitoring.st.untracked';
    const said =
      row.kind === 'show' ? t('monitoring.onDiskCount', { count: row.onDisk }) : t(movie);
    return <MetaCell w={COLUMN.held}>{said}</MetaCell>;
  }
  return (
    <Box w={COLUMN.held} shrink={0} gap={6}>
      <Text variant="meta" color="textDim">
        {t('monitoring.monitoredOf', { available: row.available, monitored: row.monitoredUnits })}
      </Text>
      <Progress
        value={ratio}
        thickness={3}
        color={row.missing === 0 ? 'success' : 'accent'}
        label={t('monitoring.statOnDisk')}
      />
    </Box>
  );
}

function MissingCell({ row }: Readonly<{ row: LibraryTitle }>) {
  return (
    <Box w={COLUMN.missing} shrink={0} align="flex-start">
      <MissingBadge row={row} />
    </Box>
  );
}

function MissingBadge({ row }: Readonly<{ row: LibraryTitle }>) {
  const t = useT();
  switch (titleStanding(row)) {
    case 'missing':
      return <Badge tone="warning">{t('monitoring.missingCount', { count: row.missing })}</Badge>;
    case 'grabbed':
      return <Badge tone="info">{t('monitoring.grabbedCount', { count: row.grabbed })}</Badge>;
    case 'notOut':
      return <Badge tone="neutral">{t('monitoring.notOut')}</Badge>;
    case 'complete':
      return <Badge tone="success">{t('monitoring.allHere')}</Badge>;
    default:
      return null;
  }
}

function SizeCell({ row }: Readonly<{ row: LibraryTitle }>) {
  const fmt = useFormat();
  return (
    <MetaCell w={COLUMN.size} end>
      {row.sizeBytes > 0 ? fmt.bytes(row.sizeBytes) : ''}
    </MetaCell>
  );
}

function AiringCell({ row }: Readonly<{ row: LibraryTitle }>) {
  const locale = useLocale();
  return (
    <MetaCell w={COLUMN.airing} end>
      {row.nextAirDate ? datedDayLabel(row.nextAirDate, locale) : ''}
    </MetaCell>
  );
}
