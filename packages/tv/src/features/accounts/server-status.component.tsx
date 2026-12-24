import { useT } from '@kromatv/ui';
import { Box, StatusDot, styles, Text, typeSpec as textRoles, useStyles } from '@kromatv/ui/kit';
import type { ServerProbe } from '#tv/shared/health/use-servers-health.hook';

/** The dot plus the round-trip time, rather than a bare "En ligne": on a LAN
 * list it's the one number that separates two live servers. */
export function ServerStatusPill({ probe }: Readonly<{ probe?: ServerProbe }>) {
  const s = useStyles(sDefinition);

  const t = useT();
  const online = probe?.online;
  let label = t('addProfile.checking');
  if (online === false) {
    label = t('addProfile.unreachable');
  } else if (probe?.latencyMs !== undefined) {
    label = `${probe.latencyMs} ms`;
  } else if (online) {
    label = t('addProfile.reachable');
  }

  return (
    <Box row align="center" gap={8} shrink={0}>
      <StatusDot online={online} />
      <Text style={s.label} color={online === false ? 'danger' : 'text/55'}>
        {label}
      </Text>
    </Box>
  );
}

const sDefinition = styles({
  label: { fontSize: textRoles.footnoteTv.size, fontWeight: '600', letterSpacing: 0.26 },
});
