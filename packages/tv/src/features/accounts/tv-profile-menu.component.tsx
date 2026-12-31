import type { KromaClient } from '@kromatv/client';
import type { User } from '@kromatv/client/accounts';
import { Avatar, Box, Text } from '@kromatv/ui/kit';
import { useAuth } from '#tv/shared/providers/auth';
import { useConnection } from '#tv/shared/providers/connection';
import { useDemo } from '#tv/shared/providers/demo';
import { PROFILE_GROUPS } from '#tv/shared/settings/groups';
import { accountPanes } from './settings/account-panes';
import { useAppPanes } from './settings/app-panes.hook';
import type { SettingsPane } from './settings/panes';
import { SettingsPanes } from './settings/settings-panes.component';

const GROUP_PANES: readonly SettingsPane[] = PROFILE_GROUPS.map((group) => ({
  kind: 'group',
  group,
}));

/** The signed-in settings (route `profileMenu`): the profile's groups, then its
 * account actions, which the shared account of the public demo has none of. */
export function TvProfileMenu() {
  const { activeServerUrl, client } = useConnection();
  const { user, switchProfile, logout, forget } = useAuth();
  const demo = useDemo();
  const appPanes = useAppPanes();
  if (!user || !client) {
    return null;
  }

  const signOut = () => {
    if (activeServerUrl) {
      forget(user.id, activeServerUrl);
    } else {
      void logout();
    }
  };

  const account = demo ? [] : accountPanes(user, { switchProfile, signOut });

  return (
    <SettingsPanes
      header={<SignedInProfile user={user} client={client} />}
      sections={[GROUP_PANES, account, appPanes]}
    />
  );
}

function SignedInProfile({ user, client }: Readonly<{ user: User; client: KromaClient }>) {
  return (
    <Box row align="center" gap={20}>
      <Avatar
        name={user.username}
        seed={user.id}
        size={72}
        roundness={0.27}
        src={client.media.artwork.resolve(user.avatarUrl, 72)}
      />
      <Text variant="headingTv" lines={1}>
        {user.username}
      </Text>
    </Box>
  );
}
