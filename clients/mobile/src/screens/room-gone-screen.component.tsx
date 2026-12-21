import { Button, EmptyState } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { Screen } from '#mobile/components/ui';
import { useT } from '#mobile/lib/i18n';

/** What an invitation's link shows once its room cannot be joined, and the
 *  way home. */
export function RoomGoneScreen() {
  const t = useT();
  const router = useRouter();
  return (
    <Screen>
      <EmptyState.Root layout="fill" icon="users-group">
        <EmptyState.Title>{t('together.roomGone')}</EmptyState.Title>
        <EmptyState.Actions>
          <Button
            variant="glass"
            icon="home"
            label={t('error.home')}
            onPress={() => router.replace('/')}
          />
        </EmptyState.Actions>
      </EmptyState.Root>
    </Screen>
  );
}
