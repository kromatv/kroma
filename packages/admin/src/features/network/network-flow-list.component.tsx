import type { Flow } from '@kromatv/client/network';
import { TABULAR } from '@kromatv/module-sdk';
import { useFormat } from '@kromatv/ui';
import { Box, ListRow, Text } from '@kromatv/ui/kit';
import { useCallerName } from '#admin/shared/network/network-callers.hook';
import { useFlowClock } from '#admin/shared/network/network-flow-clock.hook';
import { destination, flowFacts } from '#admin/shared/network/network-format';
import { RouteBadge } from '#admin/shared/network/network-route-badge.component';

interface FlowListRowProps {
  flow: Flow;
  clock: Intl.DateTimeFormat;
  callerName: (caller: string) => string;
}

function FlowListRow({ flow, clock, callerName }: Readonly<FlowListRowProps>) {
  const fmt = useFormat();
  return (
    <ListRow.Root>
      <ListRow.Label>{destination(flow.host, flow.port)}</ListRow.Label>
      <ListRow.Hint lines={1}>{`${callerName(flow.caller)} · ${flow.purpose}`}</ListRow.Hint>
      <Text variant="meta" color="textDim" lines={1}>
        {flowFacts(flow, fmt)}
      </Text>
      {flow.error ? (
        <Text variant="meta" color="danger" lines={2}>
          {flow.error}
        </Text>
      ) : null}
      <ListRow.Trailing>
        <Box align="flex-end" gap={6}>
          <Text variant="meta" color="textDim" lines={1} style={TABULAR}>
            {clock.format(flow.at)}
          </Text>
          <RouteBadge route={flow.route} />
        </Box>
      </ListRow.Trailing>
    </ListRow.Root>
  );
}

/** Connections from the server's journal as rows a phone reads without
 *  scrolling sideways: where each went, who made it and why, what it did,
 *  when, and the road it took. */
export function FlowList({ flows }: Readonly<{ flows: readonly Flow[] }>) {
  const clock = useFlowClock();
  const callerName = useCallerName();
  return (
    <ListRow.Group>
      {flows.map((flow) => (
        <FlowListRow key={flow.id} flow={flow} clock={clock} callerName={callerName} />
      ))}
    </ListRow.Group>
  );
}
