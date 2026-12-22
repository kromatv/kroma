import type { KromaClient } from '@kromatv/client';
import type { MediaItem, SmallDownload } from '@kromatv/client/media';
import { useFormat } from '@kromatv/ui';
import { useCallback, useRef } from 'react';
import { Alert } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { useDownloadOrder } from '../download-order.hook';
import { smallerOffer } from './offer';
import { sourceBytes } from './picture';

interface Sizes {
  client: KromaClient | null;
  /** Downloads the title as it is. */
  now: (item: MediaItem) => void;
  /** Has the server make the title smaller first. */
  later: (item: MediaItem) => void;
}

/** Downloads a title, asking first which size to take when the server can make
 * a smaller one that this phone plays. */
export function useSizeChoice({ client, now, later }: Sizes): (item: MediaItem) => void {
  const orderFor = useDownloadOrder();
  const show = useSizeAlert();
  const asking = useRef(false);
  return useCallback(
    (item: MediaItem) => {
      if (!client || asking.current) {
        return;
      }
      asking.current = true;
      void smallerOffer(client, orderFor(item, 'small')).then((offer) => {
        asking.current = false;
        if (offer) {
          show(item, offer, { now, later });
        } else {
          now(item);
        }
      });
    },
    [client, later, now, orderFor, show],
  );
}

function useSizeAlert() {
  const t = useT();
  const fmt = useFormat();
  return useCallback(
    (item: MediaItem, offer: SmallDownload, { now, later }: Omit<Sizes, 'client'>) => {
      const sized = (label: string, bytes: number | null | undefined, about = '') =>
        bytes ? `${label} · ${about}${fmt.bytes(bytes)}` : label;
      const hint = t('offline.smallerOffer');
      const takes = offer.minutes && fmt.duration(offer.minutes * 60_000);
      Alert.alert(
        item.metadata?.title ?? item.title,
        takes ? `${hint} ${t('offline.smallerTakes', { time: takes })}` : hint,
        [
          { text: sized(t('offline.downloadNow'), sourceBytes(item)), onPress: () => now(item) },
          {
            text: sized(t('offline.smallerLater'), offer.bytes, '~'),
            onPress: () => later(item),
          },
          { text: t('common.cancel'), style: 'cancel' },
        ],
      );
    },
    [fmt, t],
  );
}
