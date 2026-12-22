import { normalizeServerUrl, type StoredSession } from '@kromatv/client/accounts';
import { type KidsChoice, kidsDoor } from '@kromatv/core';
import { useT } from '@kromatv/ui';
import { AddTile, Box, FocusRegion, styles, useStyles } from '@kromatv/ui/kit';
import { useAuth } from '#tv/shared/providers/auth';
import { useNav } from '#tv/shared/navigation/router';
import { artUrl } from '#tv/shared/ui';
import { TvProfileTile } from './tv-profile-tile.component';
import { useDeviceKids } from './use-device-kids.hook';
import { type PickerServer, usePickerServers } from './use-picker-servers.hook';
import { useProfileEntry } from './use-profile-entry.hook';

/** The picker's row: the profiles remembered here, the Kids profiles a member
 *  here can open (ACCT-126), and the tiles that add a profile. */
export function TvProfileRow({ onMenu }: Readonly<{ onMenu: (account: StoredSession) => void }>) {
  const s = useStyles(sDefinition);
  const { accounts } = useAuth();
  const serverOf = usePickerServers(accounts);
  const kids = useDeviceKids(accounts);
  return (
    // No own scroll or clip: the page scrolls, so a focused tile's zoom and
    // ring are never cropped.
    <FocusRegion style={s.profileRow}>
      {accounts.map((account, index) => (
        <RememberedTile
          key={`${normalizeServerUrl(account.serverUrl)}|${account.user.id}`}
          account={account}
          server={serverOf(account.serverUrl)}
          kids={kids.isKids(account)}
          // tvOS picks the entry point by geometry and the web by DOM order,
          // so it is not left to chance.
          autoFocus={index === 0}
          onMenu={onMenu}
        />
      ))}
      {kids.offered.map((choice) => (
        <KidsTile
          key={`kids|${normalizeServerUrl(choice.serverUrl)}|${choice.profile.id}`}
          choice={choice}
          server={serverOf(choice.serverUrl)}
          onOpen={kids.open}
        />
      ))}
      <AddTiles accounts={accounts} />
    </FocusRegion>
  );
}

interface RememberedTileProps {
  account: StoredSession;
  server: PickerServer;
  kids: boolean;
  autoFocus: boolean;
  onMenu: (account: StoredSession) => void;
}

function RememberedTile(tile: Readonly<RememberedTileProps>) {
  const { account, server, kids, autoFocus, onMenu } = tile;
  const { enter } = useProfileEntry();
  return (
    <TvProfileTile
      {...server}
      name={account.user.username}
      seed={account.user.id}
      src={artUrl(account.serverUrl ?? '', account.user.avatarUrl)}
      locked={account.user.hasPin}
      kids={kids}
      autoFocus={autoFocus}
      onPress={() => {
        if (server.online !== false) {
          enter(account);
        }
      }}
      onLongPress={() => onMenu(account)}
    />
  );
}

interface KidsTileProps {
  choice: KidsChoice;
  server: PickerServer;
  onOpen: (choice: KidsChoice) => Promise<void>;
}

function KidsTile({ choice, server, onOpen }: Readonly<KidsTileProps>) {
  return (
    <TvProfileTile
      {...server}
      name={choice.profile.username}
      seed={choice.profile.id}
      src={artUrl(choice.serverUrl, choice.profile.avatarUrl)}
      locked={false}
      kids
      autoFocus={false}
      onPress={() => {
        if (server.online !== false) {
          void onOpen(choice);
        }
      }}
    />
  );
}

function AddTiles({ accounts }: Readonly<{ accounts: readonly StoredSession[] }>) {
  const t = useT();
  const nav = useNav();
  const { addKids } = useProfileEntry();
  const door = kidsDoor(accounts);
  return (
    <>
      <Box w={150} align="center">
        <AddTile
          label={t('profiles.addProfile')}
          onPress={() => nav.go('addProfile')}
          autoFocus={accounts.length === 0}
        />
      </Box>
      {door ? (
        <Box w={150} align="center">
          <AddTile label={t('admin.addKids')} onPress={() => addKids(door)} />
        </Box>
      ) : null}
    </>
  );
}

const sDefinition = styles({
  profileRow: {
    row: true,
    wrap: true,
    justify: 'center',
    align: 'flex-start',
    gap: 28,
    w: '100%',
    maxW: 1100,
    px: 24,
    py: 16,
  },
});
