import type { RequestKind } from '@kromatv/client/requests';
import { Table, type TableColumn, useT } from '@kromatv/module-sdk';
import { EmptyState } from '@kromatv/ui/kit';
import { FileRow } from './file-row.component';
import type { JudgedFile } from './judgement-schemas';
import type { QualityGoal } from './quality-target';

const COLUMNS: Record<RequestKind, TableColumn[]> = {
  show: [{ min: 160 }, { width: 100, from: 'md' }, { width: 210, from: 'md' }, { min: 150 }],
  movie: [{ min: 160 }, { width: 210, from: 'md' }, { min: 150 }],
};

interface TitleFilesTableProps {
  kind: RequestKind;
  files: readonly JudgedFile[];
  goal: QualityGoal | null;
}

export function TitleFilesTable({ kind, files, goal }: Readonly<TitleFilesTableProps>) {
  const t = useT();
  if (files.length === 0) {
    return (
      <EmptyState.Root icon="file-off">
        <EmptyState.Title>{t('acq.titleNoFiles')}</EmptyState.Title>
      </EmptyState.Root>
    );
  }
  return (
    <Table.Root columns={COLUMNS[kind]} label={t('acq.titleFiles')}>
      <Table.Header>
        <Table.Column>{t('acq.colFile')}</Table.Column>
        {kind === 'show' ? <Table.Column>{t('requests.colEpisode')}</Table.Column> : null}
        <Table.Column>{t('acq.colHas')}</Table.Column>
        <Table.Column>{t('requests.colState')}</Table.Column>
      </Table.Header>
      {files.map((file) => (
        <FileRow key={file.fileId} kind={kind} file={file} goal={goal} />
      ))}
    </Table.Root>
  );
}
