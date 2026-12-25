import type { DiscoveredTv } from '@kromatv/core';
import type { HandoffOutcome } from '@kromatv/core/react';
import { handoffRowHint } from '@kromatv/core/react';
import type { Translate } from '@kromatv/i18n';
import type { ReactNode } from 'react';
import { Badge } from '#ui/components/atoms/badge';
import { Icon } from '#ui/components/atoms/icon';
import { Spinner } from '#ui/components/atoms/spinner';
import { ListRow } from '#ui/components/molecules/list-row';

export interface NearbyTvListProps {
  devices: readonly DiscoveredTv[];
  /** The row a grant is in flight for, if any. */
  connectingHandle?: string | null;
  /** How the tap on this row ended, or null while it has not been tapped. */
  outcomeFor: (device: DiscoveredTv) => HandoffOutcome | null;
  onSelect: (device: DiscoveredTv) => void;
  t: Translate;
}

export function NearbyTvList({
  devices,
  connectingHandle,
  outcomeFor,
  onSelect,
  t,
}: Readonly<NearbyTvListProps>) {
  return (
    <ListRow.Group>
      {devices.map((device) => {
        const busy = connectingHandle === device.handle;
        const outcome = outcomeFor(device);
        const hint = handoffRowHint(device, busy ? 'connecting' : outcome, t);
        return (
          <ListRow.Root
            key={device.handle}
            size="sm"
            icon="device-tv"
            onPress={outcome ? undefined : () => onSelect(device)}
            busy={busy || undefined}
          >
            <ListRow.Label>{device.name}</ListRow.Label>
            {hint ? <ListRow.Hint>{hint}</ListRow.Hint> : null}
            <ListRow.Trailing>
              <RowEnd device={device} busy={busy} outcome={outcome} />
            </ListRow.Trailing>
          </ListRow.Root>
        );
      })}
    </ListRow.Group>
  );
}

// Tells your television from one that took its name.
function RowEnd({
  device,
  busy,
  outcome,
}: Readonly<{ device: DiscoveredTv; busy: boolean; outcome: HandoffOutcome | null }>): ReactNode {
  if (busy) {
    return <Spinner size={18} thickness={2} />;
  }
  if (outcome === 'done') {
    return <Icon name="check" size={18} thickness={2.4} color="success" />;
  }
  if (outcome) {
    return <Icon name="alert-triangle" size={18} thickness={2.2} color="danger" />;
  }
  return device.check ? <Badge tone="neutral">{device.check}</Badge> : null;
}
