import { useT } from '@kromatv/module-sdk';
import { Badge, Box, CodeBlock, Row, Section, Surface, Text } from '@kromatv/ui/kit';
import type { RemoteStatus } from './api.gen';
import { Note } from './progress-line.component';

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
        <Logs lines={logs} />
      </Surface>
    </Section.Root>
  );
}

function Logs({ lines }: Readonly<{ lines: readonly string[] }>) {
  const t = useT();
  return (
    <Box mt={12}>
      <CodeBlock.Root size="sm">
        <CodeBlock.Panel wrap maxHeight={288}>
          {lines.length ? lines.join('\n') : t('admin.remoteNoLogs')}
        </CodeBlock.Panel>
      </CodeBlock.Root>
    </Box>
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
