import { ModuleFailed, Table, type TableColumn, useT } from '@kromatv/module-sdk';
import { Box, Button, Row, Surface, TableSkeleton } from '@kromatv/ui/kit';
import { useAcquisitionApi } from './api.hook';
import { CutoffRow } from './cutoff-row.component';
import { EmptyNote } from './empty-note.component';
import type { CutoffEntry } from './judgement-schemas';
import { useCutoffTitles } from './use-rules.hook';
import { useSearchNow } from './use-search-now.hook';

const COLUMNS: TableColumn[] = [{ min: 200 }, { width: 150 }, { width: 160 }, { width: 150 }];

export function CutoffView() {
  const t = useT();
  const cutoff = useCutoffTitles();
  if (cutoff.loading) {
    return <TableSkeleton rows={5} />;
  }
  if (!cutoff.data) {
    return <ModuleFailed error={cutoff.error} retry={() => void cutoff.reload()} />;
  }
  if (cutoff.data.length === 0) {
    return (
      <Surface radius="xl" pad="lg">
        <EmptyNote icon="target" title={t('acq.cutoffEmpty')} />
      </Surface>
    );
  }
  return (
    <Box gap={14}>
      <Row justify="flex-end">
        <ImproveAll />
      </Row>
      <CutoffTable entries={cutoff.data} />
    </Box>
  );
}

function ImproveAll() {
  const t = useT();
  const acquisition = useAcquisitionApi();
  const { busy, start } = useSearchNow();
  return (
    <Button
      size="sm"
      icon="sparkles"
      label={t('acq.improveAll')}
      loading={busy}
      onPress={() => start(() => acquisition.searchCutoffNow())}
    />
  );
}

function CutoffTable({ entries }: Readonly<{ entries: readonly CutoffEntry[] }>) {
  const t = useT();
  return (
    <Table.Root columns={COLUMNS} label={t('monitoring.tab.upgrades')}>
      <Table.Header>
        <Table.Column>{t('requests.colTitle')}</Table.Column>
        <Table.Column>{t('acq.colProfile')}</Table.Column>
        <Table.Column>{t('acq.colBestQuality')}</Table.Column>
        <Table.Column>{t('acq.colBelow')}</Table.Column>
      </Table.Header>
      {entries.map((entry) => (
        <CutoffRow key={`${entry.kind}-${entry.tmdbId}`} entry={entry} />
      ))}
    </Table.Root>
  );
}
