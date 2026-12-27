import type { KromaClient } from '@kromatv/client';
import { useEffect, useEffectEvent } from 'react';
import { useServerReachable } from '#mobile/lib/offline/offline';
import { useOnScreen } from '#mobile/lib/on-screen.hook';
import type { EntryIndex } from './entries.hook';
import { fetchStoryboard } from './sidecars';
import type { DownloadEntry } from './store';

type Take = (entry: DownloadEntry) => Promise<void>;

async function oneByOne([next, ...rest]: DownloadEntry[], take: Take, left: AbortSignal) {
  if (next && !left.aborted) {
    await take(next);
    await oneByOne(rest, take, left);
  }
}

/** Takes the scrub bar's pictures of the downloads that came without them: the
 *  server had not made them yet. It asks once the list is read, and again each
 *  time the app comes back on screen or its server back within reach. */
export function useLatePreviews(
  client: KromaClient | null,
  { entries, loaded, addPreviews }: Pick<EntryIndex, 'entries' | 'loaded' | 'addPreviews'>,
): void {
  const onScreen = useOnScreen();
  const reachable = useServerReachable();
  const asking = loaded && onScreen && reachable ? client : null;

  const takeAll = useEffectEvent((from: KromaClient, left: AbortSignal) => {
    const take: Take = async ({ itemId, item }) => {
      const storyboard = await fetchStoryboard(from, item);
      if (storyboard) {
        addPreviews(itemId, storyboard);
      }
    };
    void oneByOne(
      entries.filter(({ storyboard }) => !storyboard),
      take,
      left,
    );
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
