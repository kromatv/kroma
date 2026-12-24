import type { KromaClient } from '@kromatv/client';
import type { MediaItem, PreparedDownload } from '@kromatv/client/media';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useDownloadOrder } from '../download-order.hook';
import { askToPrepare } from '../transfer-order';

const LOOK_AGAIN_MS = 60_000;

interface Look {
  client: KromaClient | null;
  titles: readonly { item: MediaItem }[];
  settle: (item: MediaItem, answer: PreparedDownload) => void;
}

/** Runs `look` now, every minute, and when the app comes back to the screen.
 * Returns the stop. */
function lookOften(look: () => void): () => void {
  look();
  const timer = setInterval(look, LOOK_AGAIN_MS);
  const back = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      look();
    }
  });
  return () => {
    clearInterval(timer);
    back.remove();
  };
}

/** Hands `settle` where the server stands with the smaller download of each of
 * `titles`, for as long as there are any. A server out of reach is asked again
 * the next time. */
export function useLook({ client, titles, settle }: Look): void {
  const orderFor = useDownloadOrder();
  useEffect(() => {
    if (!client || titles.length === 0) {
      return undefined;
    }
    let left = false;
    const lookAt = async ({ item }: { item: MediaItem }) => {
      const answer = await askToPrepare(client, orderFor(item)).catch(() => null);
      if (answer && !left) {
        settle(item, answer);
      }
    };
    const stop = lookOften(() => void Promise.all(titles.map(lookAt)));
    return () => {
      left = true;
      stop();
    };
  }, [client, orderFor, settle, titles]);
}
