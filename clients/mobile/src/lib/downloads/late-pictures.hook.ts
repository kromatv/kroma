import type { KromaClient } from '@kromatv/client';
import { useEffect, useEffectEvent } from 'react';
import { useServerReachable } from '#mobile/lib/offline/offline';
import { useOnScreen } from '#mobile/lib/on-screen.hook';
import type { EntryIndex } from './entries.hook';
import { fetchPoster, fetchStoryboard } from './sidecars';
import type { DownloadEntry } from './store';

type Take = (entry: DownloadEntry) => Promise<void>;

async function oneByOne([next, ...rest]: DownloadEntry[], take: Take, left: AbortSignal) {
  if (next && !left.aborted) {
    await take(next);
    await oneByOne(rest, take, left);
  }
}

type Pictures = Pick<DownloadEntry, 'storyboard' | 'posterPath'>;

async function fetchLacking(from: KromaClient, entry: DownloadEntry): Promise<Pictures | null> {
  const { item, storyboard, posterPath } = entry;
  const now = {
    storyboard: storyboard ?? (await fetchStoryboard(from, item)),
    posterPath: posterPath ?? (await fetchPoster(from, item)),
  };
  return now.storyboard === storyboard && now.posterPath === posterPath ? null : now;
}

/** Takes the pictures of the downloads that came without them: those of the
 *  scrub bar, which the server had not made yet, and the poster of a title an
 *  earlier build downloaded. It asks once the list is read, and again each time
 *  the app comes back on screen or its server back within reach. */
export function useLatePictures(
  client: KromaClient | null,
  { entries, loaded, addPictures }: Pick<EntryIndex, 'entries' | 'loaded' | 'addPictures'>,
): void {
  const onScreen = useOnScreen();
  const reachable = useServerReachable();
  const asking = loaded && onScreen && reachable ? client : null;

  const takeAll = useEffectEvent((from: KromaClient, left: AbortSignal) => {
    const take: Take = async (entry) => {
      const pictures = await fetchLacking(from, entry);
      if (pictures) {
        addPictures(entry.itemId, pictures);
      }
    };
    void oneByOne(entries, take, left);
  });

  useEffect(() => {
    if (!asking) {
      return undefined;
    }
    const leaving = new AbortController();
    takeAll(asking, leaving.signal);
    return () => leaving.abort();
  }, [asking]);
}
