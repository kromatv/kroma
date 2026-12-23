import { useT } from '@kromatv/module-sdk';
import { Badge, Row, Section, Surface, Text } from '@kromatv/ui/kit';
import type { CSSProperties } from 'react';
import type { RemoteStatus } from './api.gen';
import { Note } from './progress-line.component';

const LOG_PANE: CSSProperties = {
  margin: 0,
  marginTop: 12,
  maxHeight: 288,
  overflow: 'auto',
  padding: 12,
  borderRadius: 'var(--radius-sm)',
  border: '1px solid var(--kroma-border)',
  background: 'var(--kroma-bg)',
  font: 'var(--type-meta)',
  fontFamily: 'var(--font-mono)',
  color: 'var(--kroma-text-muted)',
};

interface TunnelStatusProps {
  status: RemoteStatus;
}

/** How the tunnel's connector is, and the last lines it wrote. */
export function TunnelStatus({ status }: Readonly<TunnelStatusProps>) {
  const t = useT();
  const { since, refusal, lastError, logs } = status;
  return (
    <Section.Root mt={28}>
      <Section.Header>
        <Section.Title>{t('admin.remoteLogs')}</Section.Title>
      </Section.Header>
      <Surface elevated border="border" pad="none" px={22} py={20}>
        <Row wrap gapX={24} gapY={6}>
          <TunnelBadge status={status} />
          {since ? (
            <Text variant="meta" color="textDim">
              {t('admin.remoteSince')} {new Date(since).toLocaleString()}
            </Text>
          ) : null}
          <Connector status={status} />
        </Row>
        {refusal ? <Note alarming>{t('admin.remoteRefusedHint', { reason: refusal })}</Note> : null}
        {lastError ? <Note alarming>{lastError}</Note> : null}
        <pre style={LOG_PANE}>{logs.length ? logs.join('\n') : t('admin.remoteNoLogs')}</pre>
      </Surface>
    </Section.Root>
  );
}

function Connector({ status }: Readonly<TunnelStatusProps>) {
  const t = useT();
  return status.binaryFound ? (
    <Text variant="meta" color="textDim">
      {status.binaryVersion ?? 'cloudflared'}
    </Text>
  ) : (
    <Text variant="meta" color="danger">
      {t('admin.remoteBinaryMissing')}
    </Text>
  );
}

/** Whether Cloudflare has the connector, in a word. */
export function TunnelBadge({ status }: Readonly<TunnelStatusProps>) {
  const t = useT();
  if (status.connections > 0) {
    return <Badge tone="success">{t('admin.remoteConnected')}</Badge>;
  }
  if (status.refusal) {
    return <Badge tone="danger">{t('admin.remoteRefused')}</Badge>;
  }
  if (status.running || status.connecting) {
    return <Badge tone="warning">{t('admin.remoteConnecting')}</Badge>;
  }
  return <Badge tone="neutral">{t('admin.remoteDisconnected')}</Badge>;
}
