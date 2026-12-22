import { Table, useT } from '@kromatv/module-sdk';
import { Box, Menu, Text } from '@kromatv/ui/kit';
import { ConditionChips } from './condition-chips.component';
import { RowMenuTrigger } from './row-menu-trigger.component';
import type { CustomFormat } from './rules-schemas';

interface FormatRowProps {
  format: CustomFormat;
  busy: boolean;
  onEdit: (format: CustomFormat) => void;
  onRemove: (format: CustomFormat) => Promise<void>;
}

export function FormatRow(props: Readonly<FormatRowProps>) {
  const { format, onEdit } = props;
  return (
    <Table.Row onPress={() => onEdit(format)}>
      <Table.Cell>
        <Box minW={0} gap={4}>
          <Text variant="meta" lines={1}>
            {format.name}
          </Text>
          <ConditionChips conditions={format.conditions} />
        </Box>
      </Table.Cell>
      <Table.Cell>
        <FormatMenu {...props} />
      </Table.Cell>
    </Table.Row>
  );
}

function FormatMenu({ format, busy, onEdit, onRemove }: Readonly<FormatRowProps>) {
  const t = useT();
  const label = t('acq.formatActionsOf', { name: format.name });
  const duplicate = () =>
    onEdit({ ...format, id: '', name: t('acq.formatCopyName', { name: format.name }) });
  return (
    <Menu.Root label={label} align="end">
      <RowMenuTrigger label={label} />
      <Menu.Item icon="edit" onSelect={() => onEdit(format)}>
        {t('acq.formatEdit')}
      </Menu.Item>
      <Menu.Item icon="copy" onSelect={duplicate}>
        {t('acq.formatDuplicate')}
      </Menu.Item>
      <Menu.Separator />
      <Menu.Item icon="trash" tone="danger" disabled={busy} onSelect={() => void onRemove(format)}>
        {t('common.delete')}
      </Menu.Item>
    </Menu.Root>
  );
}
