import type { StoredSession } from '@kromatv/client/accounts';
import { useT } from '@kromatv/ui';
import { Box, Drawer, FocusColumn, ListRow, Text } from '@kromatv/ui/kit';
import { makeClient } from '#tv/shared/device/api-client';
import { useAuth } from '#tv/shared/providers/auth';
import { useConnectionMaybe } from '#tv/shared/providers/connection';
import { AccountAvatar } from './account-avatar.component';

interface ProfileMenuProps {
  account: StoredSession;
  open: boolean;
  onClose: () => void;
}

/** The sheet over the picker that signs `account` out of this television. */
export function ProfileMenu({ account, open, onClose }: Readonly<ProfileMenuProps>) {
  const t = useT();
  const signOut = useSignOut(account);
  return (
    <Drawer.Root open={open} onClose={onClose} title={account.user.username} width="md" floating>
      <Drawer.Header>
        <HeldProfile account={account} />
      </Drawer.Header>
      <Drawer.Panel>
        <FocusColumn>
          <ListRow.Root
            icon="logout"
            size="tv"
            ground="surface"
            chevron={false}
            autoFocus
            onPress={() => {
              onClose();
              signOut();
            }}
          >
            <ListRow.Label>{t('auth.logout')}</ListRow.Label>
          </ListRow.Root>
        </FocusColumn>
      </Drawer.Panel>
    </Drawer.Root>
  );
}

function useSignOut({ serverUrl, accessToken, user }: StoredSession) {
  const { forget } = useAuth();
  const shell = useConnectionMaybe()?.platform;
  return () => {
    if (serverUrl) {
      makeClient(serverUrl, { shell })
        .accounts.logout(accessToken)
        .catch(() => undefined);
    }
    forget(user.id, serverUrl);
  };
}

function HeldProfile({ account }: Readonly<{ account: StoredSession }>) {
  const t = useT();
  return (
    <Box row align="center" gap={20}>
      <AccountAvatar account={account} size={72} roundness={0.27} />
      <Box flex gap={4}>
        <Text variant="headingTv" lines={1}>
          {account.user.username}
        </Text>
        <Text variant="labelTv" color="textDim">
          {t('settings.signOutDesc')}
        </Text>
      </Box>
    </Box>
  );
}
