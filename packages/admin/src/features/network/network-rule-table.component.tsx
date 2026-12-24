import type { NetworkView, Rule } from '@kromatv/client/network';
import { TABULAR } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { IconButton, Row, Table } from '@kromatv/ui/kit';
import { RuleActionBadge } from '#admin/features/network/network-rule-action';
import {
  type HeadedColumn,
  HeadedTable,
  TextCell,
} from '#admin/shared/console/headed-table.component';

const COLUMNS: readonly HeadedColumn[] = [
  { labelKey: 'network.colOrder', width: 48 },
  { labelKey: 'network.colCaller', flex: 1.3, min: 120 },
  { labelKey: 'network.colPurpose', flex: 0.8, min: 110 },
  { labelKey: 'network.colHost', flex: 1.4, min: 140 },
  { labelKey: 'network.colAction', width: 150 },
  { labelKey: 'network.colNote', flex: 1.2, min: 140 },
  { labelKey: null, width: 168, align: 'end' },
];

interface RuleRowProps {
  rule: Rule;
  position: number;
  last: boolean;
  networks: readonly NetworkView[];
  callerName: (caller: string) => string;
  onMove: (offset: -1 | 1) => void;
  onEdit: () => void;
  onRemove: () => void;
}

const ink = (value: string | null) => (value === null ? 'textDim' : 'text');

function RuleRow({
  rule,
  position,
  last,
  networks,
  callerName,
  onMove,
  onEdit,
  onRemove,
}: Readonly<RuleRowProps>) {
  const t = useT();
  return (
    <Table.Row>
      <TextCell color="textDim" style={TABULAR}>
        {position}
      </TextCell>
      <TextCell variant="label" color={ink(rule.caller)} lines={2}>
        {rule.caller === null ? t('network.anyCaller') : callerName(rule.caller)}
      </TextCell>
      <TextCell color={ink(rule.purpose)} lines={1}>
        {rule.purpose ?? t('network.anyPurpose')}
      </TextCell>
      <TextCell color={ink(rule.host)} lines={1}>
        {rule.host ?? t('network.anyHost')}
      </TextCell>
      <Table.Cell>
        <RuleActionBadge action={rule.action} networks={networks} />
      </Table.Cell>
      <TextCell color="textMuted" lines={2}>
        {rule.note ?? ''}
      </TextCell>
      <Table.Cell>
        <Row gap={2}>
          <IconButton
            variant="ghost"
            control="sm"
            icon="arrow-up"
            label={t('network.ruleUp', { position })}
            disabled={position === 1}
            onPress={() => onMove(-1)}
          />
          <IconButton
            variant="ghost"
            control="sm"
            icon="arrow-down"
            label={t('network.ruleDown', { position })}
            disabled={last}
            onPress={() => onMove(1)}
          />
          <IconButton
            variant="ghost"
            control="sm"
            icon="pencil"
            label={t('network.ruleEdit', { position })}
            onPress={onEdit}
          />
          <IconButton
            variant="ghost"
            control="sm"
            icon="trash"
            label={t('network.ruleRemove', { position })}
            onPress={onRemove}
          />
        </Row>
      </Table.Cell>
    </Table.Row>
  );
}

interface RuleTableProps {
  rules: readonly Rule[];
  networks: readonly NetworkView[];
  callerName: (caller: string) => string;
  onMove: (index: number, offset: -1 | 1) => void;
  onEdit: (index: number) => void;
  onRemove: (index: number) => void;
}

export function RuleTable({
  rules,
  networks,
  callerName,
  onMove,
  onEdit,
  onRemove,
}: Readonly<RuleTableProps>) {
  return (
    <HeadedTable labelKey="network.tabRules" columns={COLUMNS}>
      {rules.map((rule, index) => (
        <RuleRow
          key={rule.id}
          rule={rule}
          position={index + 1}
          last={index === rules.length - 1}
          networks={networks}
          callerName={callerName}
          onMove={(offset) => onMove(index, offset)}
          onEdit={() => onEdit(index)}
          onRemove={() => onRemove(index)}
        />
      ))}
    </HeadedTable>
  );
}
