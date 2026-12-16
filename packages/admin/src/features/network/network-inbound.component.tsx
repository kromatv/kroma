import type { InboundSummary } from '@kromatv/client/network';
import { useFormat } from '@kromatv/ui';
import { Box } from '@kromatv/ui/kit';
import { useState } from 'react';
import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import type { SummaryWindow } from '#admin/shared/network/network-host-groups';
import { InboundTable } from '#admin/features/network/network-inbound-table.component';
import { PollStatus } from '#admin/shared/network/network-poll-status.component';
import { StatGrid } from '#admin/shared/stats/stat-grid.component';
import { WindowSelect } from '#admin/shared/network/network-window-select.component';
import { EmptyNote } from '#admin/shared/page/empty-note.component';

const INBOUND_POLL_MS = 30000;

function InboundView({ summary }: Readonly<{ summary: InboundSummary }>) {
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
        <EmptyNote icon="devices" title="network.inboundEmpty" hint="network.inboundEmptyHint" />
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
