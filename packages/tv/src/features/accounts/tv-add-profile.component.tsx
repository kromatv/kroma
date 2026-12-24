import { useT } from '@kromatv/ui';
import {
  Box,
  FocusColumn,
  Spinner,
  styles,
  Text,
  useFocusNav,
  useStyles,
  typeSpec as textRoles,
} from '@kromatv/ui/kit';
import { useEffect } from 'react';
import { useConnection } from '#tv/shared/providers/connection';
import { useNav } from '#tv/shared/navigation/router';
import { useServersHealth } from '#tv/shared/health/use-servers-health.hook';
import {
  ActionRow,
  ServerRow,
  ServerRowSkeleton,
} from '#tv/features/accounts/server-row.component';
import { AuthScreen } from '#tv/shared/ui';
import { GateTitle } from './gate-title.component';
import { type ServerEntry, serverEntries } from './server-entries';

/**
 * Add-profile wizard, step 1: choose a server. Every listed server is polled
 * on its public `/api/health` so a row states what it is and whether it
 * answers before you commit to it. Picking one advances to Quick Connect.
 */
export function TvAddProfile() {
  const nav = useNav();
  const t = useT();
  const { servers, discovered, discovering, discover } = useConnection();
  useFocusNav({ onBack: nav.back, resetKey: discovered.length + servers.length });

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- run once on open.
  useEffect(() => discover(), []);

  const entries = serverEntries(discovered, servers);
  return (
    <AuthScreen>
      <Box w="100%" maxW={720}>
        <GateTitle title={t('addProfile.title')} lead={t('addProfile.subtitle')} mb={36} />
        <ServersHeading discovering={discovering} />
        <Box gap={12}>
          <ServerList entries={entries} discovering={discovering} />
          <ActionRow
            icon="plus"
            title={t('addProfile.addManually')}
            sub={t('addProfile.addManuallySub')}
            autoFocus={entries.length === 0}
            onPress={() => nav.go('connect')}
          />
        </Box>
      </Box>
    </AuthScreen>
  );
}

function ServersHeading({ discovering }: Readonly<{ discovering: boolean }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  return (
    <Box row align="center" gap={10} mb={12}>
      <Text variant="overlineTv" style={s.section} color="text/42">
        {t('addProfile.availableServers')}
      </Text>
      {discovering ? <Spinner size={22} thickness={2.5} /> : null}
    </Box>
  );
}

function ServerList({
  entries,
  discovering,
}: Readonly<{ entries: readonly ServerEntry[]; discovering: boolean }>) {
  const s = useStyles(sDefinition);
  const nav = useNav();
  const { addServer } = useConnection();
  const health = useServersHealth(entries.map((entry) => entry.url));

  const pick = ({ url, savedName }: ServerEntry) => {
    addServer(url, health[url]?.name ?? savedName);
    nav.go('quick');
  };

  // The navigator orders a group by when its children registered, not by where
  // they are: the group keeps the servers above "Add manually", and a row is
  // keyed by its place in the list for the same reason.
  return (
    <FocusColumn style={s.list}>
      {entries.map((entry, index) => (
        <ServerRow
          // oxlint-disable-next-line react/no-array-index-key -- the index IS the identity here - it is the slot in the list, and the navigator registers by mount order.
          key={index}
          address={entry.address}
          fallbackName={entry.fallbackName}
          isNew={entry.isNew}
          probe={health[entry.url]}
          autoFocus={index === 0}
          onPress={() => pick(entry)}
        />
      ))}
      {entries.length === 0 && discovering ? <ServerRowSkeleton /> : null}
    </FocusColumn>
  );
}

const sDefinition = styles({
  list: { gap: 12 },
  section: { fontSize: textRoles.footnoteTv.size },
});
