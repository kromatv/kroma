import type { KromaClient } from '@kromatv/client';
import type { MediaItem, SmallDownload } from '@kromatv/client/media';
import { useFlag } from '@kromatv/core/react';
import { useFormat } from '@kromatv/ui';
import { useRef } from 'react';
import { Alert } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { mobileVideoCodecs } from '#mobile/player/caps';
import { useDownloadOrder } from '../download-order.hook';
import { smallerOffer } from './offer';
import { sourceBytes } from './picture';

interface Sizes {
  client: KromaClient | null;
  now: (item: MediaItem) => void;
  later: (item: MediaItem) => void;
}

/** Downloads a title, asking first which size to take when the server can make
 * a smaller one that this phone plays. */
export function useSizeChoice({ client, now, later }: Sizes): (item: MediaItem) => void {
  const orderFor = useDownloadOrder();
  const hasLight = useFlag('lightDownloads');
  const show = useSizeAlert();
  const asking = useRef(false);
  return (item: MediaItem) => {
    if (!client || asking.current) {
      return;
    }
    asking.current = true;
    const video = hasLight ? mobileVideoCodecs() : undefined;
    void smallerOffer(client, orderFor(item, 'small'), video).then((offer) => {
      asking.current = false;
      if (offer) {
        show(item, offer, { now, later });
      } else {
        now(item);
      }
    });
  };
}

function useSizeAlert() {
  const t = useT();
  const fmt = useFormat();
  return (item: MediaItem, offer: SmallDownload, { now, later }: Omit<Sizes, 'client'>) => {
    const sized = (label: string, bytes: number | null | undefined, about = '') =>
      bytes ? `${label} · ${about}${fmt.bytes(bytes)}` : label;
    const hint = t(offer.now ? 'offline.lightOffer' : 'offline.smallerOffer');
    const original = t(offer.now ? 'offline.original' : 'offline.downloadNow');
    const smaller = t(offer.now ? 'offline.smaller' : 'offline.smallerLater');
    const takes = offer.minutes && fmt.duration(offer.minutes * 60_000);
    Alert.alert(
      item.metadata?.title ?? item.title,
      takes ? `${hint} ${t('offline.smallerTakes', { time: takes })}` : hint,
      [
        { text: sized(original, sourceBytes(item)), onPress: () => now(item) },
        { text: sized(smaller, offer.bytes, '~'), onPress: () => later(item) },
        { text: t('common.cancel'), style: 'cancel' },
      ],
    );
  };
}
