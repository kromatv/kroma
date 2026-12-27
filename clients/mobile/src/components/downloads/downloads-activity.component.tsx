import { type ActivityStore, activities } from '@kromatv/widgets/activities';
import { type RefObject, useRef } from 'react';
import { useDownloads } from '#mobile/lib/downloads';
import {
  type LastTold,
  useDownloadsButton,
  useDownloadsDone,
  useDownloadsLeft,
  useDownloadsTold,
} from './downloads-activity.hook';

interface FollowedProps {
  store: ActivityStore;
}

interface ToldProps extends FollowedProps {
  lastRef: RefObject<LastTold | null>;
}

function Told({ store, lastRef }: Readonly<ToldProps>): null {
  useDownloadsTold(store, lastRef);
  return null;
}

function Done({ store, lastRef }: Readonly<ToldProps>): null {
  useDownloadsDone(store, lastRef);
  return null;
}

function Followed({ store }: Readonly<FollowedProps>) {
  const { downloading, loaded, paused, queuedItems } = useDownloads();
  const lastRef = useRef<LastTold | null>(null);
  useDownloadsButton(store);
  useDownloadsLeft(store);
  if (downloading.length + paused.length + queuedItems.length > 0) {
    return <Told store={store} lastRef={lastRef} />;
  }
  return loaded ? <Done store={store} lastRef={lastRef} /> : null;
}

/** Keeps the downloads in the Dynamic Island and on the Lock Screen of an iPhone
 *  while there are any. Draws nothing. */
export function DownloadsActivity() {
  return activities ? <Followed store={activities} /> : null;
}
