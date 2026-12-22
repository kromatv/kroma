import { Button, Icon, styles, Text, useStyles } from '@kromatv/ui/kit';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProfileHead } from '#mobile/components/profile/profile-head.component';
import { ModulePages, ProfilePages } from '#mobile/components/profile/profile-pages.component';
import { useT } from '#mobile/lib/i18n';
import { boxed, contentWidth } from '#mobile/lib/layout';
import { profileIdentity } from '#mobile/lib/profile-identity';
import { useSession } from '#mobile/lib/session';
import { spacing, TAB_BAR_CLEARANCE } from '#mobile/lib/theme';

export default function ProfileScreen() {
  const s = useStyles(sDefinition);
  const { user } = useSession();
  const { top, left, right } = useSafeAreaInsets();
  const identity = profileIdentity(user);

  return (
    <ScrollView
      style={[s.screen, { paddingLeft: left, paddingRight: right }]}
      contentContainerStyle={[s.body, { paddingTop: top + spacing.xl }]}
    >
      <ProfileHead identity={identity} />
      <ProfilePages kids={!identity.editable} />
      <ModulePages />
      {identity.editable ? <SignOut /> : null}
    </ScrollView>
  );
}

function SignOut() {
  const s = useStyles(sDefinition);
  const t = useT();
  const { signOut } = useSession();

  return (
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
  signOut: { mt: spacing.sm },
  signOutText: { fontWeight: '700' },
});
