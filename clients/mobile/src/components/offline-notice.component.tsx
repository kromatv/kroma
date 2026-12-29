import { Dialog } from '@kromatv/ui/kit';
import { useRouter } from 'expo-router';
import { useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { useMayBeBlocked } from '#mobile/lib/offline/blocked-address.hook';
import { useOfflineNotice } from '#mobile/lib/offline/offline-notice.hook';
import { useSession } from '#mobile/lib/session';

/** Says over the app that its server is out of reach, and leads to the
 *  downloads where the phone has some. */
export function OfflineNotice() {
  const t = useT();
  const router = useRouter();
  const { open, close } = useOfflineNotice();
  const watchable = useDownloads().entries.length > 0;
  const { serverUrl } = useSession();
  const mayBeBlocked = useMayBeBlocked()(serverUrl ?? '');
  const hint = watchable ? 'offline.noticeHint' : 'offline.noticeEmptyHint';
  const openDownloads = () => {
    close();
    router.push('/downloads');
  };
  return (
    <Dialog.Root
      open={open}
      onClose={close}
      title={t('offline.noticeTitle')}
      description={t(mayBeBlocked ? 'offline.noticeWifiHint' : hint)}
      width="sm"
    >
      <Dialog.Media name="cloud-off" />
      <Dialog.Actions
        onCancel={close}
        cancelLabel={t('common.close')}
        onConfirm={watchable ? openDownloads : undefined}
        confirmLabel={t('offline.openDownloads')}
      />
    </Dialog.Root>
  );
}
