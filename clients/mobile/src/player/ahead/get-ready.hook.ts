import type { MediaItem, ProgressEntry } from '@kromatv/client/media';
import { audioTracksOf, resumeSeconds } from '@kromatv/core';
import { useEffect, useEffectEvent } from 'react';
import { openingAudio } from '#mobile/lib/chosen-tracks';
import { useLangPrefs } from '#mobile/lib/lang-prefs.hook';
import { useClient } from '#mobile/lib/session';
import { useChosenTracks } from '#mobile/player/use-chosen-tracks.hook';
import { getReady } from './got-ready';
import { openingUrl } from './opening-url';

interface LeftOff {
  /** Where the viewer left the title, nothing until that is known. */
  leftAt: ProgressEntry | null | undefined;
  afterMs: number;
}

function useOpeningAudio(item: MediaItem): number {
  const { audio: chosen } = useChosenTracks(item);
  const { audio: language } = useLangPrefs();
  return openingAudio(audioTracksOf(item), { item, chosen, language }) ?? 0;
}

/** Has the server write the first seconds of `item` from where it was left, once that has been
 *  known for `afterMs`. Asks nothing for a title that plays from its own file. */
export function useGetReady(item: MediaItem, { leftAt, afterMs }: LeftOff): void {
  const client = useClient();
  const audioIndex = useOpeningAudio(item);
  const startSec = leftAt === undefined ? null : resumeSeconds(leftAt, item.durationMs);

  const ask = useEffectEvent(async (from: number, audio: number) => {
    await client.session.exchangeUnderway();
    const url = openingUrl(client, item, { startSec: from, audioIndex: audio });
    if (url) {
      await getReady(url);
    }
  });

  useEffect(() => {
    if (startSec === null) {
      return undefined;
    }
    const timer = setTimeout(() => void ask(startSec, audioIndex), afterMs);
    return () => clearTimeout(timer);
  }, [startSec, audioIndex, afterMs]);
}
