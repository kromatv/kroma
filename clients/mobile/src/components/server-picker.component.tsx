import { Icon } from '@kromatv/ui/kit';
import { useT } from '#mobile/lib/i18n';
import { OnboardingBox, OnboardingTitle } from './onboarding-screen.component';
import {
  ServerList,
  ServerRow,
  ServerSectionHeader,
  ServerSectionHint,
} from './server-rows.component';
import { ErrorBanner } from './ui';

export type SavedServerRow = { url: string; name: string; host: string; offline: boolean };
export type FoundServerRow = { url: string; name: string | null; host: string };

interface ServerPickerProps {
  saved: SavedServerRow[];
  discovered: FoundServerRow[];
  busy: boolean;
  error: string | null;
  onPickSaved(url: string): void;
  onPickDiscovered(url: string): void;
  onAddServer(): void;
  onJoin(): void;
}

function SavedServer({
  server: { name, host, offline },
  onPress,
}: Readonly<{ server: SavedServerRow; onPress(): void }>) {
  const t = useT();
  const address = name === host ? null : host;
  return (
    <ServerRow
      name={name}
      host={offline ? t('profiles.serverOffline') : address}
      disabled={offline}
      dimmed={offline}
      onPress={onPress}
    />
  );
}

function KnownWays({
  saved,
  onPickSaved,
  onAddServer,
  onJoin,
}: Readonly<Pick<ServerPickerProps, 'saved' | 'onPickSaved' | 'onAddServer' | 'onJoin'>>) {
  const t = useT();
  return (
    <ServerList>
      {saved.map((server) => (
        <SavedServer key={server.url} server={server} onPress={() => onPickSaved(server.url)} />
      ))}
      <ServerRow
        name={t('connect.addServerTitle')}
        icon={<Icon name="plus" size={17} thickness={2.2} color="accentText" />}
        onPress={onAddServer}
      />
      <ServerRow
        name={t('auth.haveInvite')}
        icon={<Icon name="mail" size={17} thickness={2} color="accentText" />}
        onPress={onJoin}
      />
    </ServerList>
  );
}

function FoundServers({
  discovered,
  busy,
  onPickDiscovered,
}: Readonly<Pick<ServerPickerProps, 'discovered' | 'busy' | 'onPickDiscovered'>>) {
  const t = useT();
  if (discovered.length === 0) {
    return <ServerSectionHint>{t('connect.searchingServer')}</ServerSectionHint>;
  }
  return (
    <ServerList>
      {discovered.map((server) => (
        <ServerRow
          key={server.url}
          name={server.name ?? server.host}
          host={server.name ? server.host : null}
          disabled={busy}
          onPress={() => onPickDiscovered(server.url)}
        />
      ))}
    </ServerList>
  );
}

/** Every way to a server: one the phone knows, one by its address, one by an
 *  invitation, or one found on the network. */
export function ServerPicker({ error, ...ways }: Readonly<ServerPickerProps>) {
  const t = useT();
  return (
    <OnboardingBox>
      <OnboardingTitle title={t('auth.addProfile')} subtitle={t('nav.server')} />
      <KnownWays {...ways} />
      <ServerSectionHeader title={t('connect.localServers')} loading />
      <FoundServers {...ways} />
      <ErrorBanner message={error} />
    </OnboardingBox>
  );
}
