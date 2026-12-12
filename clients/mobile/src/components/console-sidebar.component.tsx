import { AdminPlatformContext, ConsoleMenu, useAdminPlatform } from '@kromatv/admin';
import { BackButton, Box, styles, useStyles } from '@kromatv/ui/kit';
import { useNavigation, useRouter } from 'expo-router';
import { ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ConsoleTitle } from '#mobile/components/console-title.component';
import { useSidebarAdminPlatform } from '#mobile/lib/admin-platform.hook';
import { useT } from '#mobile/lib/i18n';
import { spacing } from '#mobile/lib/theme';

function useLeaveConsole(): () => void {
  const navigation = useNavigation();
  const router = useRouter();
  return () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      router.replace('/profile');
    }
  };
}

function SidebarHeader() {
  const s = useStyles(sDefinition);
  const t = useT();
  const leave = useLeaveConsole();
  return (
    <Box style={s.header}>
      <Box style={s.bar}>
        <BackButton variant="ghost" text={t('nav.account')} onPress={leave} />
      </Box>
      <Box style={s.title}>
        <ConsoleTitle />
      </Box>
    </Box>
  );
}

/** The console's menu beside the page shown, as a sidebar: the way back to
 *  the app, the console's name and its server's, and every page, the one
 *  shown marked. A page opened from it takes the place of the one shown. */
export function ConsoleSidebar({ serverUrl }: Readonly<{ serverUrl: string }>) {
  const s = useStyles(sDefinition);
  const insets = useSafeAreaInsets();
  const platform = useSidebarAdminPlatform(useAdminPlatform(), serverUrl);
  return (
    <Box style={[s.sidebar, { paddingTop: insets.top, paddingLeft: insets.left }]}>
      <SidebarHeader />
      <ScrollView contentContainerStyle={[s.menu, { paddingBottom: insets.bottom + spacing.xl }]}>
        <AdminPlatformContext value={platform}>
          <ConsoleMenu chevron={false} />
        </AdminPlatformContext>
      </ScrollView>
    </Box>
  );
}

const sDefinition = styles({
  sidebar: { w: { base: 304, lg: 320 }, h: '100%' },
  header: { pb: spacing.md },
  bar: { row: true, align: 'center', minH: 44, px: spacing.xs },
  title: { px: spacing.md },
  menu: { px: spacing.md },
});
