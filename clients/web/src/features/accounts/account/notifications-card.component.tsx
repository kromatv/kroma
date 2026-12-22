import type { NotificationDelivery } from '@kromatv/client/notifications';
import { useT } from '@kromatv/ui';
import { Text } from '@kromatv/ui/kit';
import { useQuery } from '@tanstack/react-query';
import { NotificationMatrix } from '#web/features/accounts/account/notification-matrix.component';
import { PushCard } from '#web/features/accounts/account/push-card.component';
import { SettingCard } from '#web/shared/ui/page/setting-card.component';
import { Unread } from '#web/shared/ui/page/unread.component';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';
import { DeliveryLog } from '@kromatv/admin';

export function NotificationsCard() {
  return (
    <>
      <PushCard />
      <NotificationMatrix />
      <DeliveriesCard />
    </>
  );
}

function Deliveries({ deliveries }: Readonly<{ deliveries: NotificationDelivery[] }>) {
  const t = useT();
  return deliveries.length === 0 ? (
    <Text variant="meta" color="textDim">
      {t('notifications.deliveriesEmpty')}
    </Text>
  ) : (
    <DeliveryLog deliveries={deliveries} />
  );
}

function DeliveriesCard() {
  const { queries } = useWebRuntime();
  const t = useT();
  const { data, error, isPending } = useQuery(queries.userQueries.deliveries());

  return (
    <SettingCard
      icon="history"
      title={t('notifications.deliveries')}
      description={t('notifications.deliveriesHint')}
    >
      <Unread error={error} />
      {isPending ? <DeliveryLog deliveries={[]} pending /> : null}
      {data ? <Deliveries deliveries={data.deliveries} /> : null}
    </SettingCard>
  );
}
