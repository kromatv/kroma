import { ServedFeed } from '@kromatv/status-watch/feed';
import { type Picture, pictureOf } from '#status/lib/picture';

const PATIENCE_MS = 8000;

const FEEDS = [
  'https://status-edge.kroma.tv/feed.json',
  'https://status-host.kroma.tv/feed.json',
] as const;

/** Reads one watcher's feed, or answers null when it does not come or is not one. */
export async function readFeed(address: string): Promise<ServedFeed | null> {
  try {
    const response = await fetch(address, { signal: AbortSignal.timeout(PATIENCE_MS) });
    return ServedFeed.parse(await response.json());
  } catch {
    return null;
  }
}

const secs = () => Math.floor(Date.now() / 1000);

/**
 * Reads both feeds each time it is called. One that does not come is replaced by the last that
 * did, grown older by the time since, so it stops counting like the feed of a watcher that stopped.
 */
export function feedReader(read = readFeed): () => Promise<Picture> {
  const held = new Map<string, { feed: ServedFeed; at: number }>();
  return async () => {
    await Promise.all(
      FEEDS.map(async (address) => {
        const feed = await read(address);
        if (feed) {
          held.set(address, { feed, at: secs() });
        }
      }),
    );
    const feeds = Array.from(held.values(), ({ feed, at }) => ({
      ...feed,
      now: feed.now + secs() - at,
    }));
    return pictureOf(feeds, feeds.length ? Math.max(...feeds.map(({ now }) => now)) : secs());
  };
}
