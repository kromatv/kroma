// Cache Storage rather than localStorage: the service worker has to read these
// while no tab is open, and it has no localStorage.
const CACHE = 'kroma-push';
const RECORD = '/push-keys';

/** Where this browser keeps the keys its pushes are sealed with. The page
 * writes them and the service worker reads them. */
export const pushKeys = {
  async read(): Promise<string | null> {
    const cache = await caches.open(CACHE);
    const kept = await cache.match(RECORD);
    return kept ? kept.text() : null;
  },

  async write(text: string): Promise<void> {
    const cache = await caches.open(CACHE);
    await cache.put(RECORD, new Response(text));
  },
};
