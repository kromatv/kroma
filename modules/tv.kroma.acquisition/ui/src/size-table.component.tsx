import { Table, type TableColumn, useT } from '@kromatv/module-sdk';
import { Box, Disclosure, Text, useBreakpoint } from '@kromatv/ui/kit';
import { qualityGroups } from './quality-groups';
import type { QualityId } from './rules-schemas';
import { FIELD_LABEL, type SizeEdit, SizeRow } from './size-row.component';
import { SIZE_FIELDS } from './sizes-draft';

const WIDE_COLUMNS: TableColumn[] = [{ min: 160 }, { width: 110 }, { width: 110 }, { width: 110 }];
const NARROW_COLUMNS: TableColumn[] = [{ min: 120 }];

export function SizeTableView({
  qualities,
  ...edit
}: Readonly<SizeEdit & { qualities: readonly QualityId[] }>) {
  const t = useT();
  return (
    <Box>
      <Text variant="meta" color="textDim">
        {t('acq.sizesUnit')}
      </Text>
      {qualityGroups(qualities).map((group, at) => (
        <Disclosure.Root key={group.label ?? 'other'} defaultOpen={at === 0}>
          <Disclosure.Trigger>{group.label ?? t('acq.sizesOther')}</Disclosure.Trigger>
          <Disclosure.Panel>
            <GroupTable
              name={group.label ?? t('acq.sizesOther')}
              qualities={group.qualities}
              {...edit}
            />
          </Disclosure.Panel>
        </Disclosure.Root>
      ))}
    </Box>
  );
}

function GroupTable({
  name,
  qualities,
  ...edit
}: Readonly<SizeEdit & { name: string; qualities: readonly QualityId[] }>) {
  const t = useT();
  const narrow = useBreakpoint() === 'base';
  return (
    <Table.Root
      columns={narrow ? NARROW_COLUMNS : WIDE_COLUMNS}
      label={`${t('acq.tabSizes')} ${name}`}
    >
      {narrow ? null : (
        <Table.Header>
          <Table.Column>{t('acq.colQuality')}</Table.Column>
          {SIZE_FIELDS.map((field) => (
            <Table.Column key={field}>{t(FIELD_LABEL[field])}</Table.Column>
          ))}
        </Table.Header>
      )}
      {qualities.map((quality) => (
        <SizeRow key={quality} quality={quality} {...edit} />
      ))}
    </Table.Root>
  );
}
