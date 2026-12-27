import type { MediaItem } from '@kromatv/client/media';
import type { ActivityStore, LiveActivity } from '@kromatv/widgets/activities';
import { type RefObject, useEffect, useRef } from 'react';
import { useDownloads } from '#mobile/lib/downloads';
import { useI18n, useT } from '#mobile/lib/i18n';
import { usePosterImage } from '#mobile/lib/poster-image.hook';
import { doneMoment, downloadsMoment } from './downloads-moment';
import { useUnderWay } from './under-way.hook';

const SETTLED_MS = 5_000;

/** The activity as it was last told, and the title it was about. */
export interface LastTold {
  item: MediaItem;
  activity: LiveActivity;
}

type LastToldRef = RefObject<LastTold | null>;

const ignored = () => undefined;

/** Shows the downloads under way in their Live Activity, at each change of them. */
export function useDownloadsTold(store: ActivityStore, lastRef: LastToldRef): void {
  const { locale: language } = useI18n();
  const { transfers, titles, whole, telling } = useUnderWay();
  const [current] = transfers;
  const picture = usePosterImage(current?.item);
  const left = transfers.length;
  const [alone = whole] = titles.values();

  useEffect(() => {
    if (current) {
      const activity = downloadsMoment({
        current,
        whole: left > 1 ? whole : alone,
        titles: left,
        telling,
        language,
      });
      lastRef.current = { item: current.item, activity };
      void store.show({ activity, picture }).catch(ignored);
    }
  });
}

/** Pauses or takes up the downloads when the activity's button is pressed. */
export function useDownloadsButton(store: ActivityStore): void {
  const { downloading, paused, pause, resume } = useDownloads();
  const pressed = useRef<(action: string) => void>(ignored);
  useEffect(() => {
    pressed.current = (action) => {
      const [held, turn] = action === 'pause' ? [downloading, pause] : [paused, resume];
      for (const { item } of held) {
        turn(item.id);
      }
    };
  });
  useEffect(() => store.onPress('downloads', (action) => pressed.current(action)), [store]);
}

/** Takes the activity away when the account is left. */
export function useDownloadsLeft(store: ActivityStore): void {
  useEffect(() => () => void store.end('downloads').catch(ignored), [store]);
}

/** Ends the activity a moment after nothing is under way any more. With the last
 * title on the phone, it says so for a while. */
export function useDownloadsDone(store: ActivityStore, lastRef: LastToldRef): void {
  const t = useT();
  const { stateFor } = useDownloads();

  useEffect(() => {
    const timer = setTimeout(() => {
      const told = lastRef.current;
      const arrived = told && stateFor(told.item.id).status === 'done';
      const words = arrived ? doneMoment(told.activity, t('offline.downloaded')) : null;
      lastRef.current = null;
      void store.end('downloads', words).catch(ignored);
    }, SETTLED_MS);
    return () => clearTimeout(timer);
  }, [lastRef, stateFor, store, t]);
}
