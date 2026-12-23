import type { SessionInfo, SessionVia } from '@kromatv/client/accounts';
import type { MessageKey } from '@kromatv/i18n';
import { useFormat, useT } from '@kromatv/ui';
import { Box, DataField, styles, Text, useStyles } from '@kromatv/ui/kit';

const VIA: Record<SessionVia, MessageKey> = {
  lan: 'network.viaLan',
  vpn: 'network.viaVpn',
  tunnel: 'network.viaTunnel',
  internet: 'network.viaInternet',
};

const sDefinition = styles({
  facts: { rowGap: 16, columnGap: 28 },
  fact: { minWidth: 140, flexGrow: 1, flexBasis: 140 },
  agent: { wordBreak: 'break-all' },
});

interface FactsProps {
  session: SessionInfo;
  device: string;
}

function useFacts({ session, device }: FactsProps): [MessageKey, string | null | undefined][] {
  const t = useT();
  const fmt = useFormat();
  const { app, address, via, createdAt, lastSeen } = session;
  return [
    ['account.sessionDevice', device],
    ['account.sessionApp', app && `${app.shell} ${app.version}`],
    ['account.sessionAddress', address],
    ['account.sessionVia', via && t(VIA[via])],
    ['account.sessionSignedIn', fmt.stamp(createdAt)],
    ['account.sessionLastActive', fmt.stamp(lastSeen)],
  ];
}

/** Everything the server knows about a signed-in device, and "Not recorded" for
 *  what it does not. */
export function SessionFacts({ session, device }: Readonly<FactsProps>) {
  const t = useT();
  const s = useStyles(sDefinition);
  const facts = useFacts({ session, device });
  const unknown = t('account.sessionUnknown');
  return (
    <>
      <Box row wrap style={s.facts}>
        {facts.map(([name, value]) => (
          <Box key={name} style={s.fact}>
            <DataField.Root size="sm">
              <DataField.Label>{t(name)}</DataField.Label>
              <DataField.Value>{value ?? unknown}</DataField.Value>
            </DataField.Root>
          </Box>
        ))}
      </Box>
      <Box gap={4}>
        <Text variant="overline" color="textDim">
          {t('account.sessionUserAgent')}
        </Text>
        <Text variant="meta" color="textMuted" selectable style={s.agent}>
          {session.userAgent ?? unknown}
        </Text>
      </Box>
    </>
  );
}
