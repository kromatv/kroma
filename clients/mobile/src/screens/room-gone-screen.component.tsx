import { useRouter } from 'expo-router';
import { TroublePage } from '#mobile/components/trouble.component';
import { Screen } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';

/** What an invitation's link shows once its room cannot be joined, and the
 *  way home. */
export function RoomGoneScreen() {
  const t = useT();
  const router = useRouter();
  return (
    <Screen>
      <TroublePage
        icon="users-group"
        title={t('together.roomGone')}
        action={{ icon: 'home', label: t('error.home'), onPress: () => router.replace('/') }}
      />
    </Screen>
  );
}
