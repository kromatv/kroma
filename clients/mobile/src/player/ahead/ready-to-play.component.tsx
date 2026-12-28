import type { ItemId, MediaItem } from '@kromatv/client/media';
import { audioTracksOf, resumeSeconds } from '@kromatv/core';
import { useQuery } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { openingAudio } from '#mobile/lib/chosen-tracks';
import { useDownloads } from '#mobile/lib/downloads';
import { useLangPrefs } from '#mobile/lib/lang-prefs.hook';
import { usePlay } from '#mobile/lib/play.hook';
import { useClient } from '#mobile/lib/session';
import { useChosenTracks } from '#mobile/player/use-chosen-tracks.hook';
import { openingUrl } from './opening-url';

const SETTLED_MS = 300;

const getReady = (url: string) => fetch(url, { method: 'POST' }).catch(() => undefined);

function useOpeningAudio(item: MediaItem): number {
  const { audio: chosen } = useChosenTracks(item);
  const { audio: language } = useLangPrefs();
  return openingAudio(audioTracksOf(item), { item, chosen, language }) ?? 0;
}

function useOpeningUrl(item: MediaItem): string | null {
  const client = useClient();
  const audioIndex = useOpeningAudio(item);
  const leftAt = useQuery({ ...client.query.playback.itemProgress(item.id), staleTime: 15_000 });
  if (!leftAt.isSuccess) {
    return null;
  }
  const startSec = resumeSeconds(leftAt.data, item.durationMs);
  return openingUrl(client, item, { startSec, audioIndex });
}

function BeginningAhead({ item }: Readonly<{ item: MediaItem }>) {
  const url = useOpeningUrl(item);
  useEffect(() => {
    if (!url) {
      return undefined;
    }
    const timer = setTimeout(() => void getReady(url), SETTLED_MS);
    return () => clearTimeout(timer);
  }, [url]);
  return null;
}

/** Has the server write the first seconds of the title `id` while the page that
 * offers it is read, so that Play finds them there. Asks nothing for a download,
 * for a television, or while another screen covers the page. Draws nothing. */
export function ReadyToPlay({ id }: Readonly<{ id: ItemId }>) {
  const { media } = useClient().query;
  const { data: item } = useQuery({ ...media.item(id), staleTime: Infinity });
  const isOnScreen = useIsFocused();
  const { device } = usePlay();
  const { status } = useDownloads().stateFor(id);
  const isWanted = isOnScreen && !device && status !== 'done';
  return isWanted && item ? <BeginningAhead key={id} item={item} /> : null;
}
