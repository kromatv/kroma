import type { Report } from '@kromatv/client/reports';
import { TABULAR, Table } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Avatar, EmptyState, TableSkeleton, Text } from '@kromatv/ui/kit';
import { Pill, PillDot } from '#admin/pill.component';
import { categoryMeta, kindLabelKey, soft, statusMeta } from '#admin/report-meta';

const COLUMNS = [{ min: 200 }, { width: 128 }, { width: 150 }, { width: 96 }, { width: 116 }];

function SubjectCell({ report }: Readonly<{ report: Report }>) {
  const t = useT();
  const said = report.message ? ` · ${report.message}` : '';
  return (
    <Table.Cell>
      <Text variant="label" lines={1}>
        {report.subjectTitle}
      </Text>
      <Text variant="meta" color="textDim" lines={1} mt={3}>
        {t(kindLabelKey(report.subjectKind))}
        {said}
      </Text>
    </Table.Cell>
  );
}

function ReporterCell({ name }: Readonly<{ name: string | null }>) {
  const t = useT();
  return (
    <Table.Cell row gap={10}>
      <Avatar name={name ?? '?'} size={26} circle />
      <Text variant="meta" color="textMuted" lines={1}>
        {name ?? t('reports.unknownUser')}
      </Text>
    </Table.Cell>
  );
}

function ReportRow({ report, onOpen }: Readonly<{ report: Report; onOpen: () => void }>) {
  const t = useT();
  const cat = categoryMeta(report.category);
  const st = statusMeta(report.status);
  return (
    <Table.Row onPress={onOpen}>
      <SubjectCell report={report} />
      <Table.Cell>
        <Pill ink={cat.color} bg={soft(cat.color)} variant="overline">
          {t(cat.labelKey)}
        </Pill>
      </Table.Cell>
      <ReporterCell name={report.reportedByName} />
      <Table.Cell>
        <Text variant="meta" color="textDim" style={TABULAR}>
          {new Date(report.createdAt).toLocaleDateString()}
        </Text>
      </Table.Cell>
      <Table.Cell>
        <Pill ink={st.color} bg={soft(st.color)} leading={<PillDot tone={st.color} />}>
          {t(st.labelKey)}
        </Pill>
      </Table.Cell>
    </Table.Row>
  );
}

function Nothing({ filed }: Readonly<{ filed: boolean }>) {
  const t = useT();
  return (
    <EmptyState.Root icon="flag">
      <EmptyState.Title>{filed ? t('reports.noMatch') : t('reports.empty')}</EmptyState.Title>
    </EmptyState.Root>
  );
}

interface ReportsTableProps {
  rows: readonly Report[];
  loaded: boolean;
  filed: boolean;
  onOpen: (report: Report) => void;
}

/** The queue: one row per report the filters keep, a press opening it. */
export function ReportsTable({ rows, loaded, filed, onOpen }: Readonly<ReportsTableProps>) {
  const t = useT();
  return (
    <Table.Root columns={COLUMNS}>
      <Table.Header>
        <Table.Column>{t('reports.colTitle')}</Table.Column>
        <Table.Column>{t('reports.colCategory')}</Table.Column>
        <Table.Column>{t('reports.colReporter')}</Table.Column>
        <Table.Column>{t('reports.colDate')}</Table.Column>
        <Table.Column>{t('reports.colStatus')}</Table.Column>
      </Table.Header>
      {rows.map((report) => (
        <ReportRow key={report.id} report={report} onOpen={() => onOpen(report)} />
      ))}
      {loaded ? null : <TableSkeleton rows={8} />}
      {loaded && rows.length === 0 ? <Nothing filed={filed} /> : null}
    </Table.Root>
  );
}
