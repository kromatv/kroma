import { LicenceReady } from '#site/components/plus/licence-ready.component';
import { PlusNotice } from '#site/components/plus/plus-notice.component';
import { type OrderView, useOrder } from '#site/lib/use-order.hook';
import { m } from '#site/paraglide/messages';

const SAID: Readonly<Record<OrderView['state'], { title: () => string; lead: () => string }>> = {
  loading: { title: m.plus_thanks_title, lead: m.plus_order_loading },
  unpaid: { title: m.plus_thanks_title, lead: m.plus_order_unpaid },
  ready: { title: m.plus_order_ready_title, lead: m.plus_order_ready_lead },
  used: { title: m.plus_order_used_title, lead: m.plus_order_used_lead },
  ended: { title: m.plus_order_ended_title, lead: m.plus_order_ended_lead },
  none: { title: m.plus_thanks_title, lead: m.plus_thanks_intro },
  failed: { title: m.plus_thanks_title, lead: m.plus_order_failed },
};

/** What became of the purchase this browser made, and what is left to do with it. */
export function OrderPanel() {
  const order = useOrder();
  const { title, lead } = SAID[order.state];
  return (
    <PlusNotice title={title()} lead={lead()}>
      {order.state === 'ready' ? (
        <LicenceReady licenceKey={order.key} hint={m.plus_order_key_hint()} />
      ) : null}
    </PlusNotice>
  );
}
