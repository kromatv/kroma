import type { RelayRoute } from '@kromatv/client/network';
import { useT } from '@kromatv/module-sdk';
import { Badge, Box, CopyButton, Row, Text } from '@kromatv/ui/kit';
import { Note } from './progress-line.component';

const SHOWN = {
  connected: { tone: 'success', label: 'admin.plusAddressOpen', hint: null },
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

export type Reached = Exclude<RelayRoute, { state: 'off' }>;

interface RelayAddressProps {
  title: string;
  route: Reached;
  /** What to say of the address once people get through. */
  openHint: string;
}

/** An address the relay leads to, and what is missing while nobody gets through. */
export function RelayAddress({ title, route, openHint }: Readonly<RelayAddressProps>) {
  const t = useT();
  const { address } = route;
  const { tone, label, hint } = SHOWN[standingOf(route)];
  const isOpen = route.state === 'connected';
  const said = [isOpen ? openHint : hint && t(hint), detailOf(route)];
  return (
    <Box>
      <Row between gap={16}>
        <Text variant="meta">{title}</Text>
        <Badge tone={tone}>{t(label)}</Badge>
      </Row>
      <Row gap={4} mt={6}>
        <Box shrink={1} minW={0}>
          <Text variant="meta">{address}</Text>
        </Box>
        {isOpen ? <CopyButton value={address} iconOnly /> : null}
      </Row>
      {said.map((line) => (line ? <Note key={line}>{line}</Note> : null))}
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
