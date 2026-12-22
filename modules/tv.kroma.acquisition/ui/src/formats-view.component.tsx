import { Table, type TableColumn, useT } from '@kromatv/module-sdk';
import { Box, Button, Row, Surface } from '@kromatv/ui/kit';
import { useState } from 'react';
import { blankCondition } from './condition-draft';
import { EmptyNote } from './empty-note.component';
import { FormatEditor } from './format-editor.component';
import { FormatRow } from './format-row.component';
import { Notice } from './notice.component';
import type { CustomFormat, RulesView } from './rules-schemas';
import { useFormatRemoval } from './use-format-removal.hook';

const COLUMNS: TableColumn[] = [{ min: 200 }, { width: 64 }];

const blank = () => ({ id: '', name: '', conditions: [blankCondition('releaseTitle')] });

export function FormatsView({
  rules,
  onSaved,
}: Readonly<{ rules: RulesView; onSaved: () => Promise<void> }>) {
  const t = useT();
  const removal = useFormatRemoval(onSaved);
  const [editing, setEditing] = useState<CustomFormat | null>(null);
  return (
    <Box gap={16}>
      <Row justify="flex-end">
        <Button
          size="sm"
          icon="plus"
          label={t('acq.formatNew')}
          onPress={() => setEditing(blank())}
        />
      </Row>
      <Notice tone="danger" text={removal.error} />
      <FormatTable formats={rules.formats} removal={removal} onEdit={setEditing} />
      {editing ? (
        <FormatEditor
          format={editing}
          taken={rules.formats.map((format) => format.id)}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
        />
      ) : null}
    </Box>
  );
}

interface FormatTableProps {
  formats: readonly CustomFormat[];
  removal: ReturnType<typeof useFormatRemoval>;
  onEdit: (format: CustomFormat) => void;
}

function FormatTable({ formats, removal, onEdit }: Readonly<FormatTableProps>) {
  const t = useT();
  if (formats.length === 0) {
    return (
      <Surface radius="xl" pad="lg">
        <EmptyNote icon="flask" title={t('acq.formatsEmpty')} hint={t('acq.formatsEmptyHint')} />
      </Surface>
    );
  }
  return (
    <Table.Root columns={COLUMNS} label={t('acq.tabFormats')}>
      <Table.Header>
        <Table.Column>{t('acq.colFormat')}</Table.Column>
        <Table.Cell />
      </Table.Header>
      {formats.map((format) => (
        <FormatRow
          key={format.id}
          format={format}
          busy={removal.busy}
          onEdit={onEdit}
          onRemove={removal.remove}
        />
      ))}
    </Table.Root>
  );
}
