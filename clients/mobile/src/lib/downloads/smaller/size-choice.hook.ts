import type { KromaClient } from '@kromatv/client';
import type { MediaItem, SmallDownload } from '@kromatv/client/media';
import { useFlag } from '@kromatv/core/react';
import { useFormat } from '@kromatv/ui';
import { useDeviceStore } from '@kromatv/ui/device-store';
import { useRef } from 'react';
import { Alert } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import { mobileVideoCodecs } from '#mobile/player/caps';
import { useDownloadOrder } from '../download-order.hook';
import { lineSpeed } from '../pace/line';
import { timeLeft } from '../pace/time-left';
import { smallerOffer } from './offer';
import { sourceBytes } from './picture';
import { asksSize } from './size-asked';
import { originalSeconds, smallerSeconds } from './time';

interface Sizes {
  client: KromaClient | null;
  now: (item: MediaItem) => void;
  later: (item: MediaItem) => void;
}

interface Asked {
  item: MediaItem;
  offer: SmallDownload;
  speed: number | null;
}

/** Downloads a title. A viewer who chooses each time is asked first which size
 * to take, when the server can make a smaller one that this phone plays, and told
 * how long each takes as far as that is known. */
export function useSizeChoice({ client, now, later }: Sizes): (item: MediaItem) => void {
  const orderFor = useDownloadOrder();
  const hasLight = useFlag('lightDownloads');
  const store = useDeviceStore();
  const show = useSizeAlert();
  const asking = useRef(false);
  return (item: MediaItem) => {
    if (!client || asking.current) {
      return;
    }
    if (!asksSize(store)) {
      now(item);
      return;
    }
    asking.current = true;
    const video = hasLight ? mobileVideoCodecs() : undefined;
    const answers = [
      smallerOffer(client, orderFor(item, 'small'), video),
      lineSpeed(store),
    ] as const;
    void Promise.all(answers).then(([offer, speed]) => {
      asking.current = false;
      if (offer) {
        show({ item, offer, speed }, { now, later });
      } else {
        now(item);
      }
    });
  };
}

const sized = (label: string, weight: string | number | null | undefined) =>
  weight ? `${label} · ${weight}` : label;

function useSizeAlert() {
  const t = useT();
  const fmt = useFormat();
  const takes = useTimes();
  return (asked: Asked, { now, later }: Omit<Sizes, 'client'>) => {
    const { item, offer } = asked;
    const weight = sourceBytes(item);
    const hint = t(offer.now ? 'offline.lightOffer' : 'offline.smallerOffer');
    const original = t(offer.now ? 'offline.original' : 'offline.downloadNow');
    const smaller = t(offer.now ? 'offline.smaller' : 'offline.smallerLater');
    Alert.alert(item.metadata?.title ?? item.title, [hint, ...takes(asked)].join(' '), [
      { text: sized(original, weight && fmt.bytes(weight)), onPress: () => now(item) },
      {
        text: sized(smaller, offer.bytes && `~${fmt.bytes(offer.bytes)}`),
        onPress: () => later(item),
      },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  };
}

function useTimes() {
  const t = useT();
  return ({ item, offer, speed }: Asked): string[] => {
    const smaller = smallerSeconds(offer, speed);
    const original = originalSeconds(sourceBytes(item), speed);
    return [
      smaller ? t('offline.smallerTakes', { time: timeLeft(t, smaller) }) : [],
      original ? t('offline.originalTakes', { time: timeLeft(t, original) }) : [],
    ].flat();
  };
}
