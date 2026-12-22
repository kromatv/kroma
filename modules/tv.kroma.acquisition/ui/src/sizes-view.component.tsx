import { useT } from '@kromatv/module-sdk';
import { Box, Button, Field, Row, Text } from '@kromatv/ui/kit';
import { useState } from 'react';
import { Notice } from './notice.component';
import type { RulesView } from './rules-schemas';
import { Segments } from './segments.component';
import { SizeTableView } from './size-table.component';
import { RUNTIME_OF, SIZE_TABLES, type SizeTable } from './sizes-draft';
import { useSizesForm } from './use-sizes-form.hook';

const TABLE_LABEL: Record<SizeTable, string> = {
  movie: 'acq.sizesMovies',
  episode: 'acq.sizesEpisodes',
};

const RUNTIME_W = 180;

export function SizesView({
  rules,
  onSaved,
}: Readonly<{ rules: RulesView; onSaved: () => Promise<void> }>) {
  const t = useT();
  const form = useSizesForm(rules, onSaved);
  const [table, setTable] = useState<SizeTable>('movie');
  return (
    <Box gap={14}>
      <Notice tone="danger" text={form.error} />
      <Row wrap between gap={12} align="flex-end">
        <TablePicker table={table} onPick={setTable} />
        <RuntimeAndSave table={table} form={form} />
      </Row>
      {form.bad ? (
        <Text variant="meta" color="dangerHover">
          {t('acq.sizesBad')}
        </Text>
      ) : null}
      <SizeTableView
        table={table}
        qualities={rules.qualities}
        draft={form.draft}
        bad={form.bad}
        onCell={form.onCell}
      />
    </Box>
  );
}

interface TablePickerProps {
  table: SizeTable;
  onPick: (next: SizeTable) => void;
}

function TablePicker({ table, onPick }: Readonly<TablePickerProps>) {
  const t = useT();
  return (
    <Segments
      label={t('acq.sizesFor')}
      options={SIZE_TABLES}
      value={table}
      labelOf={(one) => t(TABLE_LABEL[one])}
      size="sm"
      onPick={onPick}
    />
  );
}

function RuntimeAndSave({
  table,
  form,
}: Readonly<{ table: SizeTable; form: ReturnType<typeof useSizesForm> }>) {
  const t = useT();
  const runtime = RUNTIME_OF[table];
  return (
    <Row gap={10} align="flex-end">
      <Box w={RUNTIME_W}>
        <Field.Root
          label={t('acq.defaultRuntime')}
          size="sm"
          invalid={form.bad === runtime}
          value={form.draft[runtime]}
          onValueChange={(minutes) => form.onRuntime(table, minutes)}
        >
          <Field.Input type="number" />
        </Field.Root>
      </Box>
      <Button
        size="sm"
        icon="check"
        label={t('common.save')}
        loading={form.busy}
        disabled={form.bad !== null}
        onPress={form.save}
      />
    </Row>
  );
}
