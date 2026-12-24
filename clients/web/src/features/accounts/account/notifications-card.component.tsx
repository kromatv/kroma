import { SettingsSection } from '@kromatv/app';
import { useT } from '@kromatv/ui';
import { useQuery } from '@tanstack/react-query';
import { NotificationMatrix } from '#web/features/accounts/account/notification-matrix.component';
import { PushCard } from '#web/features/accounts/account/push-card.component';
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

function DeliveriesCard() {
  const { queries } = useWebRuntime();
  const t = useT();
  const { data, error, isPending } = useQuery(queries.userQueries.deliveries());

  return (
    <SettingsSection title={t('notifications.deliveries')} hint={t('notifications.deliveriesHint')}>
      <Unread error={error} />
      {isPending ? <DeliveryLog deliveries={[]} pending /> : null}
      {data ? <DeliveryLog deliveries={data.deliveries} /> : null}
    </SettingsSection>
  );
}
