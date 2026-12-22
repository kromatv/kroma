import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Surface, Text } from '@kromatv/ui/kit';
import { DeliveryLog } from '#admin/features/notifications/delivery-log.component';
import { Polled } from '#admin/shared/page/poll-status.component';

const POLL_MS = 15_000;

/** The server's recent pushes, every account included: what was attempted, to
 *  which device, and why it did not arrive. */
export function NotificationDeliveries() {
  const t = useT();
  const { client } = useAdminHost();
  const poll = usePoll(
    ['admin', 'notifications', 'deliveries'],
    () => client.admin.notifications.deliveries(),
    POLL_MS,
  );
  return (
    <Surface elevated pad="none" p={22} radius="xl" border="border" gap={16}>
      <Box gap={4}>
        <Text variant="label">{t('admin.deliveriesTitle')}</Text>
        <Text variant="meta" color="textDim">
          {t('admin.deliveriesSub')}
        </Text>
      </Box>
      <Polled poll={poll} rows={3}>
        {(data) => <DeliveryLog deliveries={data.deliveries} />}
      </Polled>
    </Surface>
  );
}
