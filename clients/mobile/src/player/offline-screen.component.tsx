import { useRouter } from 'expo-router';
import { useT } from '#mobile/lib/i18n';
import { useRecheckServer } from '#mobile/lib/offline/offline';
import { PlayerTrouble } from './player-trouble.component';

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
    <PlayerTrouble
      kromie="offline"
      title={t('offline.noticeTitle')}
      hint={message ?? t('offline.playHint')}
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
