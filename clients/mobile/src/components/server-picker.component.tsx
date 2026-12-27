import { Box, ListRow, styles } from '@kromatv/ui/kit';
import { ScrollView } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { spacing } from '#mobile/lib/theme';
import { OnboardingBox, OnboardingTitle } from './onboarding-screen.component';
import { SavedServers, type SavedServersProps } from './saved-servers.component';
import { SearchingRow, ServerRow, ServerSection } from './server-rows.component';
import { ErrorBanner } from './ui';

/** A server found on the network, as the list of servers shows it. */
export type FoundServerRow = { url: string; name: string | null; host: string };

interface WaysInProps {
  onAddServer(): void;
  onJoin(): void;
}

interface FoundServersProps {
  discovered: readonly FoundServerRow[];
  busy: string | null;
  onPickDiscovered(url: string): void;
}

type ServerPickerProps = SavedServersProps &
  WaysInProps &
  FoundServersProps & { error: string | null };

function WaysIn({ onAddServer, onJoin }: Readonly<WaysInProps>) {
  const t = useT();
  return (
    <ListRow.Group>
      <ServerRow way icon="plus" name={t('connect.addServerTitle')} onPress={onAddServer} />
      <ServerRow way icon="mail" name={t('auth.haveInvite')} onPress={onJoin} />
    </ListRow.Group>
  );
}

function FoundServers({ discovered, busy, onPickDiscovered }: Readonly<FoundServersProps>) {
  const t = useT();
  return (
    <ServerSection title={t('connect.localServers')}>
      {discovered.length === 0 ? (
        <SearchingRow>{t('connect.searchingServer')}</SearchingRow>
      ) : (
        discovered.map(({ url, name, host }) => (
          <ServerRow
            key={url}
            icon="server-2"
            name={name ?? host}
            note={name ? host : null}
            disabled={busy !== null}
            asked={busy === url}
            onPress={() => onPickDiscovered(url)}
          />
        ))
      )}
    </ServerSection>
  );
}

/** Every way to a server: one the phone knows, one by its address, one by an
 *  invitation, or one found on the network, which comes last because it grows
 *  while the reader looks. */
export function ServerPicker({ error, ...ways }: Readonly<ServerPickerProps>) {
  const t = useT();
  return (
    <OnboardingBox>
      <ScrollView style={s.scroll} contentContainerStyle={s.content}>
        <Box>
          <OnboardingTitle title={t('auth.addProfile')} subtitle={t('connect.chooseServer')} />
          <ErrorBanner message={error} />
        </Box>
        {ways.saved.length > 0 ? <SavedServers {...ways} /> : null}
        <WaysIn {...ways} />
        <FoundServers {...ways} />
      </ScrollView>
    </OnboardingBox>
  );
}

const s = styles({
  scroll: { grow: 0 },
  content: { gap: 28, pb: spacing.md },
});
