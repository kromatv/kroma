import type { RelayRoute } from '@kromatv/client/network';
import { useAdminHost, usePoll, useT } from '@kromatv/module-sdk';
import { Badge, Box, CopyButton, Row, Text } from '@kromatv/ui/kit';
import { PlusName } from './plus-name.component';
import { Note } from './progress-line.component';

const POLL_MS = 4000;

const SHOWN = {
  connected: {
    tone: 'success',
    label: 'admin.plusAddressOpen',
    hint: 'admin.plusAddressHint',
  },
  connecting: { tone: 'warning', label: 'admin.plusAddressConnecting', hint: null },
  securing: {
    tone: 'warning',
    label: 'admin.remoteDirectAsking',
    hint: 'admin.plusAddressSecuring',
  },
  uncertified: {
    tone: 'danger',
    label: 'admin.remoteDirectNoCertificate',
    hint: 'admin.plusAddressNoCertificate',
  },
  unreachable: {
    tone: 'danger',
    label: 'admin.plusAddressUnreachable',
    hint: 'admin.plusAddressUnreachableHint',
  },
  refused: {
    tone: 'danger',
    label: 'admin.plusAddressRefused',
    hint: 'admin.plusAddressRefusedHint',
  },
  full: { tone: 'danger', label: 'admin.plusAddressRefused', hint: 'admin.plusAddressFull' },
} as const;

type Reached = Exclude<RelayRoute, { state: 'off' }>;

interface PlusAddressProps {
  /** What its owner chose for the server to be reached by. */
  name: string | null;
}

/** Where people reach this server through the relay, and what is missing while they cannot. */
export function PlusAddress({ name }: Readonly<PlusAddressProps>) {
  const { client } = useAdminHost();
  const { data } = usePoll(['admin', 'network', 'relay'], () => client.network.relay(), POLL_MS);
  return data && data.state !== 'off' ? (
    <Box gap={12}>
      <Address route={data} />
      {data.takesNames ? <PlusName name={name} address={data.address} /> : null}
    </Box>
  ) : null;
}

function Address({ route }: Readonly<{ route: Reached }>) {
  const t = useT();
  const { address } = route;
  const { tone, label, hint } = SHOWN[standingOf(route)];
  const detail = detailOf(route);
  return (
    <Box>
      <Row between gap={16}>
        <Text variant="meta">{t('admin.plusAddress')}</Text>
        <Badge tone={tone}>{t(label)}</Badge>
      </Row>
      <Row gap={4} mt={6}>
        <Box shrink={1} minW={0}>
          <Text variant="meta">{address}</Text>
        </Box>
        {route.state === 'connected' ? <CopyButton value={address} iconOnly /> : null}
      </Row>
      {hint ? <Note>{t(hint)}</Note> : null}
      {detail ? <Note>{detail}</Note> : null}
    </Box>
  );
}

function standingOf(route: Reached): keyof typeof SHOWN {
  if (route.state === 'unsigned') {
    return route.why === null ? 'securing' : 'uncertified';
  }
  return route.state === 'refused' && route.why === 'full' ? 'full' : route.state;
}

function detailOf(route: Reached): string | null {
  return route.state === 'unsigned' || route.state === 'unreachable' ? route.why : null;
}
