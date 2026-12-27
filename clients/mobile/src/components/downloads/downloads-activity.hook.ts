import type { MediaItem } from '@kromatv/client/media';
import { hashString } from '@kromatv/core';
import type { ActivityStore, LiveActivity, PicturedActivity } from '@kromatv/widgets/activities';
import { type RefObject, useEffect, useRef } from 'react';
import { useDownloads } from '#mobile/lib/downloads';
import { useT } from '#mobile/lib/i18n';
import { useClient } from '#mobile/lib/session';
import { doneMoment, downloadsMoment } from './downloads-moment';
import { useUnderWay } from './under-way.hook';

const POSTER_WIDTH = 160;
const SETTLED_MS = 5_000;

/** The activity as it was last told, and the title it was about. */
export interface LastTold {
  item: MediaItem;
  activity: LiveActivity;
}

type LastToldRef = RefObject<LastTold | null>;

const ignored = () => undefined;

function usePosterOf(item: MediaItem | undefined): PicturedActivity['picture'] {
  const { artwork } = useClient().media;
  const url = item && artwork.posterFor(item, POSTER_WIDTH);
  return url ? { url, file: hashString(url).toString(36) } : null;
}

/** Shows the downloads under way in their Live Activity, at each change of them. */
export function useDownloadsTold(store: ActivityStore, lastRef: LastToldRef): void {
  const { pace } = useDownloads();
  const { transfers, whole, telling } = useUnderWay();
  const [current] = transfers;
  const picture = usePosterOf(current?.item);
  const run = new Set([...Object.keys(pace.read().carried), ...transfers.map((t) => t.item.id)]);

  useEffect(() => {
    if (current) {
      const activity = downloadsMoment({ current, whole, titles: run.size, telling });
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
