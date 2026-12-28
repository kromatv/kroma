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
import { type Transfer, transfersOf } from './transfers';

interface FollowedProps {
  store: ActivityStore;
}

interface DoneProps extends FollowedProps {
  lastRef: RefObject<LastTold | null>;
}

interface ToldProps extends DoneProps {
  current: Transfer;
}

function Told({ store, lastRef, current }: Readonly<ToldProps>): null {
  useDownloadsTold(store, lastRef, current);
  return null;
}

function Done({ store, lastRef }: Readonly<DoneProps>): null {
  useDownloadsDone(store, lastRef);
  return null;
}

function Followed({ store }: Readonly<FollowedProps>) {
  const downloads = useDownloads();
  const [current] = transfersOf(downloads);
  const lastRef = useRef<LastTold | null>(null);
  useDownloadsButton(store);
  useDownloadsLeft(store);
  if (current) {
    return <Told store={store} lastRef={lastRef} current={current} />;
  }
  return downloads.loaded ? <Done store={store} lastRef={lastRef} /> : null;
}

/** Keeps the downloads in the Dynamic Island and on the Lock Screen of an iPhone
 *  while there are any. Draws nothing. */
export function DownloadsActivity() {
  return activities ? <Followed store={activities} /> : null;
}
