import { useFlag } from '@kromatv/core/react';
import { useDeviceStore } from '@kromatv/ui/device-store';
import { useMemo } from 'react';
import { mobileVideoCodecs } from '#mobile/player/caps';
import { useDownloadOrder } from '../download-order.hook';
import { OrderPlanner, type Planning } from './order-planner';
import { asksSize } from './size-asked';

type Given = Pick<Planning, 'holds' | 'titles'> & { client: Planning['client'] | null };

/** The {@link OrderPlanner} of this phone, null before there is a server to ask. */
export function useOrderPlanner({ client, holds, titles }: Given): OrderPlanner | null {
  const chosen = useDownloadOrder();
  const store = useDeviceStore();
  const hasLight = useFlag('lightDownloads');
  return useMemo(() => {
    if (!client) {
      return null;
    }
    const video = () => (hasLight && !asksSize(store) ? mobileVideoCodecs() : null);
    return new OrderPlanner({ client, chosen, holds, titles, video });
  }, [chosen, client, hasLight, holds, store, titles]);
}
