import { Denied, useCap } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, PageHeader } from '@kromatv/ui/kit';
import { NotificationBench } from '#admin/features/notifications/notification-bench.component';
import { NotificationDeliveries } from '#admin/features/notifications/notification-deliveries.component';

/** The notifications console: writing one and sending it, and what became of
 *  the pushes this server already sent. */
export function NotificationsScreen() {
  const t = useT();
  const allowed = useCap('settings.manage');
  if (!allowed) {
    return <Denied />;
  }
  return (
    <>
      <PageHeader.Root>
        <PageHeader.Title>{t('admin.notificationsTitle')}</PageHeader.Title>
        <PageHeader.Subtitle>{t('admin.notificationsSub')}</PageHeader.Subtitle>
      </PageHeader.Root>
      <Box gap={24}>
        <NotificationBench />
        <NotificationDeliveries />
      </Box>
    </>
  );
}
