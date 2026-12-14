import type { InboundSummary } from '@kromatv/client/network';
import { useFormat, useT } from '@kromatv/ui';
import { Box, EmptyState } from '@kromatv/ui/kit';
import { useState } from 'react';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import type { SummaryWindow } from '#admin/network-host-groups';
import { InboundTable } from '#admin/network-inbound-table.component';
import { PollStatus } from '#admin/network-poll-status.component';
import { StatGrid } from '#admin/stat-grid.component';
import { WindowSelect } from '#admin/network-window-select.component';

const INBOUND_POLL_MS = 30000;

function InboundView({ summary }: Readonly<{ summary: InboundSummary }>) {
  const t = useT();
  const fmt = useFormat();
  const { totals, rows } = summary;
  return (
    <>
      <StatGrid
        stats={[
          { labelKey: 'network.statRequests', value: totals.requests },
          { labelKey: 'network.statClients', value: totals.addresses },
          { labelKey: 'network.statIn', value: fmt.bytes(totals.bytesIn) },
          { labelKey: 'network.statOut', value: fmt.bytes(totals.bytesOut) },
        ]}
      />
      {rows.length === 0 ? (
        <EmptyState.Root icon="devices">
          <EmptyState.Title>{t('network.inboundEmpty')}</EmptyState.Title>
          <EmptyState.Hint>{t('network.inboundEmptyHint')}</EmptyState.Hint>
        </EmptyState.Root>
      ) : (
        <InboundTable rows={rows} />
      )}
    </>
  );
}

export function NetworkInbound() {
  const { client } = useAdminHost();
  const [days, setDays] = useState<SummaryWindow>(7);
  const poll = usePoll(
    ['admin', 'network', 'inbound', days],
    () => client.network.inbound(days),
    INBOUND_POLL_MS,
  );

  return (
    <Box gap={20}>
      <Box align="flex-start">
        <WindowSelect value={days} onValueChange={setDays} />
      </Box>
      <PollStatus poll={poll} rows={6} />
      {poll.data ? <InboundView summary={poll.data} /> : null}
    </Box>
  );
}
