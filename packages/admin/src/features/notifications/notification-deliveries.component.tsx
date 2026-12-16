import { useAdminHost } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Box, Surface, Text } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { DeliveryLog } from '#admin/features/notifications/delivery-log.component';

const FRESH_MS = 15_000;

/** The server's recent pushes, every account included: what was attempted, to
 *  which device, and why it did not arrive. */
export function NotificationDeliveries() {
  const t = useT();
  const { client } = useAdminHost();
  const { data, isPending } = useQuery({
    queryKey: ['admin', 'notifications', 'deliveries'],
    queryFn: () => client.admin.notifications.deliveries(),
    staleTime: FRESH_MS,
  });
  return (
    <Surface elevated pad="none" p={22} radius="xl" border="border" gap={16}>
      <Box gap={4}>
        <Text variant="label">{t('admin.deliveriesTitle')}</Text>
        <Text variant="meta" color="textDim">
          {t('admin.deliveriesSub')}
        </Text>
      </Box>
      <DeliveryLog deliveries={data?.deliveries ?? []} pending={isPending} />
    </Surface>
  );
}
