import type { KromaClient } from '@kromatv/client';
import type { MediaItem, PreparedDownload } from '@kromatv/client/media';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { useT } from '#mobile/lib/i18n';
import type { DownloadAccount } from '../owners';
import type { DownloadEntry } from '../store';
import { type HeldTitles, useHeldTitles } from './held.hook';
import { useLook } from './look.hook';

/** A title whose smaller picture the server has yet to finish, with how far it
 * is from 0 to 1 once any of it is made. */
export interface WaitingTitle {
  item: MediaItem;
  progress: number | null;
}

export interface SmallerDownloads {
  waiting: WaitingTitle[];
  smaller: ReadonlySet<string>;
  ask: (item: MediaItem) => void;
  giveUp: (itemId: string) => void;
}

interface Downloads {
  client: KromaClient | null;
  account: DownloadAccount | null;
  entries: DownloadEntry[];
  enqueue: (item: MediaItem) => void;
}

/** The titles this account waits for in their smaller size, and the ids of all
 * it downloads in that size. The server is asked about each when it joins, when
 * the app comes back to the screen, and every minute; one whose picture is made
 * goes to the transfer queue. */
export function useSmallerDownloads({
  client,
  account,
  entries,
  enqueue,
}: Downloads): SmallerDownloads {
  const titles = useHeldTitles(account);
  const { held, keep } = titles;
  const unmade = held.filter((title) => !title.made);
  const { progress, settle } = useAnswers(titles, enqueue);
  useLook({ client, titles: unmade, settle });
  useForgetFinished(titles, entries);

  const ask = (item: MediaItem) => keep(item, false);
  const giveUp = useGiveUp(titles, client);
  const waiting = useMemo(
    () => unmade.map(({ item }) => ({ item, progress: progress[item.id] ?? null })),
    [progress, unmade],
  );
  const smaller = useMemo(() => new Set(held.map(({ item }) => item.id)), [held]);
  return { waiting, smaller, ask, giveUp };
}

function useAnswers({ keep, forget }: HeldTitles, enqueue: Downloads['enqueue']) {
  const [progress, setProgress] = useState<Record<string, number | null>>({});
  const refused = useRefusal(enqueue);
  const settle = useCallback(
    (item: MediaItem, answer: PreparedDownload) => {
      if (answer.status === 'waiting') {
        setProgress((known) => ({ ...known, [item.id]: answer.progress }));
        return;
      }
      if (answer.status === 'refused') {
        forget(item.id);
        refused(item);
        return;
      }
      keep(item, true);
      enqueue(item);
    },
    [enqueue, forget, keep, refused],
  );
  return { progress, settle };
}

function useRefusal(downloadNow: Downloads['enqueue']) {
  const t = useT();
  return (item: MediaItem) => {
    Alert.alert(item.metadata?.title ?? item.title, t('offline.smallerRefused'), [
      { text: t('offline.downloadNow'), onPress: () => downloadNow(item) },
      { text: t('common.cancel'), style: 'cancel' },
    ]);
  };
}

function useForgetFinished({ held, forget }: HeldTitles, entries: DownloadEntry[]) {
  useEffect(() => {
    const done = held.find(({ item }) => entries.some((entry) => entry.itemId === item.id));
    if (done) {
      forget(done.item.id);
    }
  }, [entries, forget, held]);
}

function useGiveUp({ held, forget }: HeldTitles, client: KromaClient | null) {
  return useCallback(
    (itemId: string) => {
      const title = held.find(({ item }) => item.id === itemId);
      if (title) {
        forget(itemId);
        void client?.media.download.giveUpSmall(title.item.id).catch(() => undefined);
      }
    },
    [client, forget, held],
  );
}
