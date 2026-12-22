import { LicenceReady } from '#site/components/plus/licence-ready.component';
import { PlusLockup } from '#site/components/plus/plus-lockup.component';
import { SpectrumHeading } from '#site/components/plus/spectrum-heading.component';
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
    <div className="flex flex-col items-center text-center">
      <PlusLockup className="h-8 sm:h-9" />
      <div aria-live="polite">
        <h1 className="mt-9 text-balance font-display text-5xl font-extrabold leading-none text-text sm:text-7xl">
          <SpectrumHeading text={title()} />
        </h1>
        <p className="mx-auto mt-6 max-w-xl text-pretty text-lg leading-relaxed text-muted">
          {lead()}
        </p>
      </div>
      {order.state === 'ready' ? (
        <div className="mt-11 flex w-full justify-center">
          <LicenceReady licenceKey={order.key} />
        </div>
      ) : null}
    </div>
  );
}
