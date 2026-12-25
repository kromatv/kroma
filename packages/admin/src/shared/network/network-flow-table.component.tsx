import { type Flow, type Rule, UNDECLARED_RULE } from '@kromatv/client/network';
import { TABULAR } from '@kromatv/module-sdk';
import { useFormat, useT } from '@kromatv/ui';
import { Badge, Box, Table, Text } from '@kromatv/ui/kit';
import { useMemo } from 'react';
import { useCallerName } from '#admin/shared/network/network-callers.hook';
import { useFlowClock } from '#admin/shared/network/network-flow-clock.hook';
import { destination, flowDuration, flowVolume } from '#admin/shared/network/network-format';
import { RouteBadge } from '#admin/shared/network/network-route-badge.component';
import {
  type HeadedColumn,
  HeadedTable,
  TextCell,
} from '#admin/shared/console/headed-table.component';

const COLUMNS: readonly HeadedColumn[] = [
  { labelKey: 'network.colTime', width: 88 },
  { labelKey: 'network.colCaller', flex: 1.2, min: 120 },
  { labelKey: 'network.colPurpose', flex: 0.8, min: 110 },
  { labelKey: 'network.colDestination', flex: 1.8, min: 160 },
  { labelKey: 'network.colRoute', width: 92 },
  { labelKey: 'network.colStatus', width: 72 },
  { labelKey: 'network.colVolume', flex: 1, min: 96, align: 'end' },
  { labelKey: 'network.colDuration', width: 88, align: 'end' },
  { labelKey: 'network.colRule', flex: 1, min: 120 },
];

const ABSENT = '-';

interface RuleRef {
  position: number;
  rule: Rule;
}

function DestinationCell({ flow }: Readonly<{ flow: Flow }>) {
  return (
    <Box minW={0}>
      <Text variant="meta" lines={1}>
        {destination(flow.host, flow.port)}
      </Text>
      <Text variant="meta" color={flow.error ? 'danger' : 'textDim'} lines={1}>
        {flow.error ?? flow.method}
      </Text>
    </Box>
  );
}

function RuleCell({
  id,
  rules,
}: Readonly<{ id: string | null; rules: ReadonlyMap<string, RuleRef> }>) {
  const t = useT();
  if (id === null) {
    return (
      <Text variant="meta" color="textDim" lines={1}>
        {t('network.ruleDefault')}
      </Text>
    );
  }
  if (id === UNDECLARED_RULE) {
    return <Badge tone="danger">{t('network.ruleUndeclared')}</Badge>;
  }
  const ref = rules.get(id);
  const detail = ref ? (ref.rule.note ?? ref.rule.host) : null;
  return (
    <Box minW={0}>
      <Text variant="meta" lines={1}>
        {ref ? t('network.ruleNumber', { position: ref.position }) : id}
      </Text>
      {detail ? (
        <Text variant="meta" color="textDim" lines={1}>
          {detail}
        </Text>
      ) : null}
    </Box>
  );
}

interface FlowRowProps {
  flow: Flow;
  clock: Intl.DateTimeFormat;
  rules: ReadonlyMap<string, RuleRef>;
  callerName: (caller: string) => string;
}

function FlowRow({ flow, clock, rules, callerName }: Readonly<FlowRowProps>) {
  const fmt = useFormat();
  return (
    <Table.Row>
      <TextCell color="textDim" style={TABULAR}>
        {clock.format(flow.at)}
      </TextCell>
      <TextCell variant="label" lines={2}>
        {callerName(flow.caller)}
      </TextCell>
      <TextCell color="textMuted" lines={1}>
        {flow.purpose}
      </TextCell>
      <Table.Cell>
        <DestinationCell flow={flow} />
      </Table.Cell>
      <Table.Cell>
        <RouteBadge route={flow.route} />
      </Table.Cell>
      <TextCell color="textMuted" style={TABULAR}>
        {flow.status ?? ABSENT}
      </TextCell>
      <TextCell color="textMuted" style={TABULAR} lines={1}>
        {flowVolume(flow, fmt)}
      </TextCell>
      <TextCell color="textMuted" style={TABULAR}>
        {flowDuration(flow.durationMs, fmt)}
      </TextCell>
      <Table.Cell>
        <RuleCell id={flow.rule} rules={rules} />
      </Table.Cell>
    </Table.Row>
  );
}

interface FlowTableProps {
  flows: readonly Flow[];
  rules: readonly Rule[];
}

/** Connections from the server's journal, one row each, with the rule that
 *  decided each one numbered as it stands in `rules`. */
export function FlowTable({ flows, rules }: Readonly<FlowTableProps>) {
  const callerName = useCallerName();
  const clock = useFlowClock();
  const byId = useMemo(
    () => new Map(rules.map((rule, index) => [rule.id, { position: index + 1, rule }])),
    [rules],
  );
  return (
    <HeadedTable labelKey="network.tabConnections" columns={COLUMNS}>
      {flows.map((flow) => (
        <FlowRow key={flow.id} flow={flow} clock={clock} rules={byId} callerName={callerName} />
      ))}
    </HeadedTable>
  );
}
