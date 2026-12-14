// Account tab: identity, a card of destination rows and one of the pages
// modules add, sign-out. Everything else lives in dedicated pages.

import { isAnyAdmin } from '@kromatv/module-sdk';
import { useFormat } from '@kromatv/ui';
import {
  Box,
  Button,
  radius as cornerRadius,
  Icon,
  styles,
  Text,
  useSidebar,
  useStyles,
} from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '#mobile/components/avatar.component';
import { useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { boxed, contentWidth } from '#mobile/lib/layout';
import { type AppModulePage, useAppModulePages } from '#mobile/lib/modules/app-module-pages';
import { type ProfileIdentity, profileIdentity } from '#mobile/lib/profile-identity';
import { useClient, useSession } from '#mobile/lib/session';
import { radius, spacing, TAB_BAR_CLEARANCE, type } from '#mobile/lib/theme';

function Row({
  icon,
  label,
  value,
  onPress,
}: Readonly<{
  icon: React.ReactNode;
  label: string;
  value?: string;
  onPress(): void;
}>) {
  const s = useStyles(sDefinition);

  return (
    <Pressable onPress={onPress} style={({ pressed }) => [s.row, pressed && s.rowPressed]}>
      <Box style={s.rowIconLabel}>
        <Box style={s.rowIconBox}>{icon}</Box>
        <Text style={s.rowLabel}>{label}</Text>
      </Box>
      <Box style={s.rowRight}>
        {value ? (
          <Text lines={1} style={s.rowValue}>
            {value}
          </Text>
        ) : null}
        <Icon name="chevron-right" size={16} thickness={2.2} color="textDim" />
      </Box>
    </Pressable>
  );
}

export default function Profile() {
  const s = useStyles(sDefinition);
  const { user } = useSession();
  const insets = useSafeAreaInsets();
  const identity = profileIdentity(user);

  return (
    <ScrollView
      // Horizontal insets on the frame keep the centered column clear of the
      // landscape notch; the body's own padding stays the visual gutter.
      style={[s.screen, { paddingLeft: insets.left, paddingRight: insets.right }]}
      contentContainerStyle={[s.body, { paddingTop: insets.top + spacing.xl }]}
    >
      <Identity identity={identity} />
      <ProfileRows kids={!identity.editable} />
      <ModulePageRows />
      {identity.editable ? <SignOut /> : null}
    </ScrollView>
  );
}

function Identity({ identity }: Readonly<{ identity: ProfileIdentity }>) {
  const s = useStyles(sDefinition);
  const router = useRouter();
  return (
    <Pressable
      disabled={!identity.editable}
      onPress={() => router.push('/edit-profile')}
      style={({ pressed }) => [s.identity, pressed && s.identityPressed]}
    >
      <IdentityAvatar identity={identity} />
      <Text style={s.username}>{identity.name}</Text>
      {identity.addresses.map((address) => (
        <Text key={address} style={s.email}>
          {address}
        </Text>
      ))}
    </Pressable>
  );
}

function IdentityAvatar({ identity }: Readonly<{ identity: ProfileIdentity }>) {
  const s = useStyles(sDefinition);
  const avatar = useClient().media.artwork.resolve(identity.avatarPath);
  return (
    <Box>
      <Avatar uri={avatar} name={identity.name} size={96} />
      {identity.editable ? (
        <Box style={s.editBadge}>
          <Icon name="pencil" size={13} thickness={1.8} color="accentInk" />
        </Box>
      ) : null}
    </Box>
  );
}

function ProfileRows({ kids }: Readonly<{ kids: boolean }>) {
  const s = useStyles(sDefinition);
  const t = useT();
  const router = useRouter();
  const { switchProfile } = useSession();
  return (
    <Box style={s.card}>
      <Row
        icon={<Icon name="users" size={19} thickness={2} color="accentText" />}
        label={t('nav.changeProfile')}
        onPress={() => switchProfile()}
      />
      {kids ? null : (
        <Row
          icon={<Icon name="lock" size={19} thickness={2.2} color="accentText" />}
          label={t('account.profileLock')}
          onPress={() => router.push('/profile-pin')}
        />
      )}
      <DownloadsRow />
      {kids ? null : (
        <Row
          icon={<Icon name="device-tv" size={19} thickness={1.8} color="accentText" />}
          label={t('connect.title')}
          onPress={() => router.push('/connect-device')}
        />
      )}
      <Row
        icon={<Icon name="settings" size={19} thickness={1.8} color="accentText" />}
        label={t('nav.settings')}
        onPress={() => router.push('/settings')}
      />
      <ConsoleRow />
    </Box>
  );
}

function ConsoleRow() {
  const t = useT();
  const router = useRouter();
  const { user } = useSession();
  if (!isAnyAdmin(user)) {
    return null;
  }
  return (
    <Row
      icon={<Icon name="server" size={19} thickness={1.8} color="accentText" />}
      label={t('nav.server')}
      onPress={() => router.push('/admin')}
    />
  );
}

function ModulePageRows() {
  const pages = useAppModulePages();
  return pages.length > 0 ? <ModulePagesOnPhone pages={pages} /> : null;
}

function ModulePagesOnPhone({ pages }: Readonly<{ pages: readonly AppModulePage[] }>) {
  const s = useStyles(sDefinition);
  const router = useRouter();
  const { narrow } = useSidebar();
  if (!narrow) {
    return null;
  }
  return (
    <Box style={s.card}>
      {pages.map((page) => (
        <Row
          key={page.key}
          icon={<Icon name={page.icon} size={19} thickness={1.8} color="accentText" />}
          label={page.label}
          onPress={() => router.push(page.href)}
        />
      ))}
    </Box>
  );
}

function DownloadsRow() {
  const t = useT();
  const fmt = useFormat();
  const router = useRouter();
  const downloads = useDownloads();
  return (
    <Row
      icon={<Icon name="download" size={19} thickness={2} color="accentText" />}
      label={t('offline.downloads')}
      value={downloads.entries.length > 0 ? fmt.bytes(downloads.totalBytes) : undefined}
      onPress={() => router.push('/downloads')}
    />
  );
}

function SignOut() {
  const s = useStyles(sDefinition);
  const t = useT();
  const { signOut } = useSession();
  return (
    // The kit ghost inks text-colored; the danger reading comes via children.
    <Button variant="ghost" style={s.signOut} onPress={() => signOut()}>
      <Icon name="logout" size={18} thickness={1.8} color="danger" />
      <Text color="danger" style={s.signOutText}>
        {t('auth.logout')}
      </Text>
    </Button>
  );
}

const sDefinition = styles({
  screen: { flex: true, bg: 'bg' },
  body: { gap: spacing.md, p: spacing.md, pb: TAB_BAR_CLEARANCE, ...boxed(contentWidth.grouped) },
  identity: { align: 'center', gap: 3, mb: spacing.md },
  identityPressed: { opacity: 0.85 },
  editBadge: {
    absolute: true,
    end: -2,
    bottom: -2,
    center: true,
    w: 28,
    h: 28,
    bg: 'accent',
    radius: cornerRadius.mobile,
    border: 'bg',
    borderWidth: 3,
  },
  username: { ...type.heading, mt: spacing.sm },
  email: { ...type.caption },
  card: { px: 6, py: 4, bg: 'surface1', radius: radius.lg },
  row: {
    row: true,
    between: true,
    align: 'center',
    gap: spacing.md,
    minH: 54,
    px: spacing.sm,
    radius: radius.md,
  },
  rowPressed: { bg: 'surface2' },
  rowIconLabel: { row: true, align: 'center', shrink: 1, gap: 12 },
  rowIconBox: { center: true, w: 34, h: 34, bg: 'accentSoft', radius: cornerRadius.md },
  rowLabel: { ...type.body, fontWeight: '500' },
  rowRight: { row: true, align: 'center', shrink: 1, gap: 8 },
  rowValue: { ...type.caption, shrink: 1 },
  signOut: { mt: spacing.sm },
  // No `...type.body` here: the app ramp bakes the default ink, which would
  // sit after Text's own danger colour and win.
  signOutText: { fontWeight: '700' },
});
