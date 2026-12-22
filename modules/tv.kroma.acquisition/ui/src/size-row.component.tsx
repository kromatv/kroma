import { Table, useFormat, useT } from '@kromatv/module-sdk';
import { Box, Field, Row, Text, useBreakpoint } from '@kromatv/ui/kit';
import type { QualityId } from './rules-schemas';
import {
  cellKey,
  limitBytes,
  SIZE_FIELDS,
  type SizeField,
  type SizesDraft,
  type SizeTable,
} from './sizes-draft';
import { useQualityLabel } from './use-quality-label.hook';

export const FIELD_LABEL: Record<SizeField, string> = {
  min: 'acq.sizeMin',
  preferred: 'acq.sizePreferred',
  max: 'acq.sizeMax',
};

export interface SizeEdit {
  table: SizeTable;
  draft: SizesDraft;
  bad: string | null;
  onCell: (key: string, value: string) => void;
}

type SizeRowProps = Readonly<SizeEdit & { quality: QualityId }>;

export function SizeRow(props: SizeRowProps) {
  const narrow = useBreakpoint() === 'base';
  return narrow ? <StackedSizes {...props} /> : <SizeColumns {...props} />;
}

function StackedSizes(props: SizeRowProps) {
  return (
    <Table.Row>
      <Table.Cell gap={6} minW={0}>
        <QualityCeiling {...props} />
        <Row gap={8} align="flex-end">
          {SIZE_FIELDS.map((field) => (
            <Box key={field} flex>
              <SizeEntry {...props} field={field} />
            </Box>
          ))}
        </Row>
      </Table.Cell>
    </Table.Row>
  );
}

function SizeColumns(props: SizeRowProps) {
  return (
    <Table.Row>
      <Table.Cell gap={6} minW={0}>
        <QualityCeiling {...props} />
      </Table.Cell>
      {SIZE_FIELDS.map((field) => (
        <Table.Cell key={field}>
          <SizeEntry {...props} field={field} hideLabel />
        </Table.Cell>
      ))}
    </Table.Row>
  );
}

function QualityCeiling({ table, quality, draft }: SizeRowProps) {
  const t = useT();
  const fmt = useFormat();
  const label = useQualityLabel();
  const ceiling = limitBytes(draft, table, quality);
  const minutes = table === 'movie' ? draft.movieRuntime : draft.episodeRuntime;
  return (
    <Box gap={2}>
      <Text variant="meta" lines={1}>
        {label(quality)}
      </Text>
      {ceiling === null ? null : (
        <Text variant="meta" color="textDim" lines={1}>
          {t('acq.sizeCeiling', { size: fmt.bytes(ceiling), minutes })}
        </Text>
      )}
    </Box>
  );
}

function SizeEntry({
  table,
  quality,
  field,
  draft,
  bad,
  onCell,
  hideLabel,
}: SizeRowProps & Readonly<{ field: SizeField; hideLabel?: boolean }>) {
  const t = useT();
  const label = useQualityLabel();
  const key = cellKey(table, quality, field);
  return (
    <Field.Root
      label={`${label(quality)} ${t(FIELD_LABEL[field])}`}
      hideLabel={hideLabel}
      size="sm"
      invalid={bad === key}
      value={draft.cells[key] ?? ''}
      onValueChange={(next) => onCell(key, next)}
    >
      <Field.Input type="number" placeholder="0" />
    </Field.Root>
  );
}
