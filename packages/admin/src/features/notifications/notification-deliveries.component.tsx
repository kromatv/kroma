import { useAdminHost, usePoll } from '@kromatv/module-sdk';
import { useT } from '@kromatv/ui';
import { Section } from '@kromatv/ui/kit';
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
    <Section.Root>
      <Section.Header>
        <Section.Title>{t('admin.deliveriesTitle')}</Section.Title>
      </Section.Header>
      <Polled poll={poll} rows={3}>
        {(data) => <DeliveryLog deliveries={data.deliveries} />}
      </Polled>
      <Section.Footer>{t('admin.deliveriesSub')}</Section.Footer>
    </Section.Root>
  );
}
