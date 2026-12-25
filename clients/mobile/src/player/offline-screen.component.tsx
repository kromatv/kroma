import { useRouter } from 'expo-router';
import { useT } from '#mobile/lib/i18n';
import { useRecheckServer } from '#mobile/lib/offline/offline';
import { PlayerStatusScreen } from './player-status-screen.component';

/** The player with its server out of reach: a way to the downloads, and a retry
 *  that asks the server again first. `message` replaces the line that says the
 *  title is not downloaded. */
export function OfflineScreen({
  message,
  onBack,
  onRetry,
}: Readonly<{ message?: string; onBack(): void; onRetry(): void }>) {
  const t = useT();
  const router = useRouter();
  const recheck = useRecheckServer();
  return (
    <PlayerStatusScreen
      icon="cloud-off"
      title={t('offline.noticeTitle')}
      message={message ?? t('offline.playHint')}
      action={{
        icon: 'download',
        label: t('offline.downloads'),
        onPress: () => router.replace('/downloads'),
      }}
      onBack={onBack}
      onRetry={() => {
        recheck();
        onRetry();
      }}
    />
  );
}
