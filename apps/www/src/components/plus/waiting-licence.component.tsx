import { useSyncExternalStore } from 'react';
import { L } from '#site/components/localized-link';
import { textLink } from '#site/components/text-link';
import { keptOrder } from '#site/lib/plus-orders';
import { onWindow } from '#site/lib/window-event';
import { m } from '#site/paraglide/messages';

const onStorage = onWindow('storage');
const isWaiting = () => keptOrder() !== null;
const isWaitingAtBuild = () => false;

/** Brings somebody who paid and closed the page back to the licence they have not used. */
export function WaitingLicence() {
  if (!useSyncExternalStore(onStorage, isWaiting, isWaitingAtBuild)) {
    return null;
  }
  return (
    <p className="plus-tile plus-ring mx-auto mt-12 flex w-fit max-w-full flex-wrap items-center justify-center gap-x-4 gap-y-2 px-7 py-4 text-center text-text">
      {m.plus_order_waiting()}
      <L to="/plus/thanks" className={textLink}>
        {m.plus_order_turn_on()}
      </L>
    </p>
  );
}
