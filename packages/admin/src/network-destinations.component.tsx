import type { NetworkSummary } from '@kromatv/client/network';
import { useFormat, useT } from '@kromatv/ui';
import { Box, Callout, EmptyState } from '@kromatv/ui/kit';
import { useMemo, useState } from 'react';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { DestinationTable } from '#admin/network-destination-table.component';
import { groupByHost, type SummaryWindow } from '#admin/network-host-groups';
import { type HostAction, useHostRule } from '#admin/network-host-rule.hook';
import { PollStatus } from '#admin/network-poll-status.component';
import { StatGrid } from '#admin/stat-grid.component';
import { WindowSelect } from '#admin/network-window-select.component';

const SUMMARY_POLL_MS = 30000;

function Totals({ summary }: Readonly<{ summary: NetworkSummary }>) {
  const fmt = useFormat();
  const { totals } = summary;
  return (
    <StatGrid
      stats={[
        { labelKey: 'network.statFlows', value: totals.flows },
        {
          labelKey: 'network.statBlocked',
          value: totals.blocked,
          color: totals.blocked > 0 ? 'danger' : 'text',
        },
        { labelKey: 'network.statIn', value: fmt.bytes(totals.bytesIn) },
        { labelKey: 'network.statOut', value: fmt.bytes(totals.bytesOut) },
      ]}
    />
  );
}

interface DestinationsViewProps {
  summary: NetworkSummary;
  onHostAction: (host: string, action: HostAction) => void;
}

function DestinationsView({ summary, onHostAction }: Readonly<DestinationsViewProps>) {
  const t = useT();
  const groups = useMemo(() => groupByHost(summary.rows), [summary]);
  return (
    <>
      <Totals summary={summary} />
      {groups.length === 0 ? (
        <EmptyState.Root icon="world">
          <EmptyState.Title>{t('network.destinationsEmpty')}</EmptyState.Title>
          <EmptyState.Hint>{t('network.destinationsEmptyHint')}</EmptyState.Hint>
        </EmptyState.Root>
      ) : (
        <DestinationTable groups={groups} onHostAction={onHostAction} />
      )}
    </>
  );
}

/** Where connections went over a window of days: every caller's, or only
 * `caller`'s, whose host rules then apply to it alone. */
export function NetworkDestinations({ caller }: Readonly<{ caller?: string }>) {
  const { client } = useAdminHost();
  const [days, setDays] = useState<SummaryWindow>(7);
  const scope = caller ?? null;
  const poll = usePoll(
    ['admin', 'network', 'summary', days, scope],
    () => client.network.summary(days, caller),
    SUMMARY_POLL_MS,
  );
  const hostRule = useHostRule(scope);

  return (
    <Box gap={20}>
      <Box align="flex-start">
        <WindowSelect value={days} onValueChange={setDays} />
      </Box>
      {hostRule.error ? (
        <Callout.Root tone="danger">
          <Callout.Title>{hostRule.error}</Callout.Title>
        </Callout.Root>
      ) : null}
      <PollStatus poll={poll} rows={6} />
      {poll.data ? (
        <DestinationsView
          summary={poll.data}
          onHostAction={(host, action) => void hostRule.apply(host, action)}
        />
      ) : null}
    </Box>
  );
}
