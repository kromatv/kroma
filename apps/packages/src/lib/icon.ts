import { DEFAULT_REPO, type Env, edgeCache } from '#site/lib/catalog';

const cachedFor = (cacheTtl: number): RequestInit & { cf: { cacheTtl: number } } => ({
  cf: { cacheTtl },
});

const fetchIcon = (src: string, url: URL): Promise<Response> =>
  url.searchParams.has('fresh')
    ? fetch(`${src}?cb=${Date.now()}`, cachedFor(0))
    : fetch(src, cachedFor(300));

/** The package icon of the configured repo, through the edge cache. `?fresh`
 *  skips the copy held there and replaces it. The cache key is the SOURCE url,
 *  not the request, so no client query param busts it. */
export async function iconResponse(
  url: URL,
  env: Env,
  waitUntil: (p: Promise<unknown>) => void,
): Promise<Response> {
  const repo = env.GITHUB_REPO || DEFAULT_REPO;
  const src = `https://raw.githubusercontent.com/${repo}/main/clients/synology/spk/PACKAGE_ICON_256.PNG`;
  const cache = edgeCache();
  const hit = url.searchParams.has('fresh') ? undefined : await cache?.match(src);
  if (hit) {
    return hit;
  }
  const res = await fetchIcon(src, url);
  if (!res.ok) {
    return new Response('icon unavailable', { status: 404 });
  }
  const out = new Response(res.body, {
    headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=3600' },
  });
  if (cache) {
    waitUntil(cache.put(src, out.clone()));
  }
  return out;
}
