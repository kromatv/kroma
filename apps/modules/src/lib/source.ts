import { report } from '#site/lib/log';

export type Env = {
  GITHUB_REPO?: string;
  GITHUB_TOKEN?: string;
};

export const DEFAULT_REPO = 'kromatv/kroma';

const CATALOG_COPIES = {
  fresh: 'https://kroma-modules.cache/catalog-fresh',
  stale: 'https://kroma-modules.cache/catalog-stale',
  maxAge: 300,
};
const STALE_TTL = 604_800;

export const UNAVAILABLE = JSON.stringify({
  schema: 2,
  modules: [],
  error: 'catalog unavailable',
});

export const edgeCache = (): Cache | undefined =>
  (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;

export function githubHeaders(env: Env | undefined): Record<string, string> {
  const out: Record<string, string> = { 'user-agent': 'kroma-module-registry' };
  if (env?.GITHUB_TOKEN) {
    out.authorization = `Bearer ${env.GITHUB_TOKEN}`;
  }
  return out;
}

export function jsonResponse(body: string, maxAge: number, status = 200): Response {
  return new Response(body, {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': `public, max-age=${maxAge}`,
      'access-control-allow-origin': '*',
    },
  });
}

// The rolling release that holds nothing but the merged catalog. It used to be
// `releases/latest/download/modules.json`, which tied the catalog to the SERVER
// release: modules could only be published when a version shipped, and `latest`
// described "the modules built alongside the newest server" rather than the
// newest of each module. Modules now release on their own `<id>@<version>` tags
// and modules.yml merges them into this one asset.
const CATALOG_TAG = 'modules';

async function fetchUpstream(env: Env | undefined): Promise<string> {
  const repo = env?.GITHUB_REPO || DEFAULT_REPO;
  const res = await fetch(
    `https://github.com/${repo}/releases/download/${CATALOG_TAG}/modules.json`,
    { headers: githubHeaders(env), redirect: 'follow' },
  );
  if (!res.ok) {
    throw new Error(`modules.json ${res.status}`);
  }
  return res.text();
}

interface EdgeCopies {
  fresh: string;
  stale: string;
  maxAge: number;
}

/** What `upstream` answers, read through the edge cache: the fresh copy while it
 *  lasts, else upstream (both copies refilled in the background), else the stale
 *  copy. Throws upstream's error when there is no copy to fall back on. */
export async function throughEdge(
  copies: EdgeCopies,
  upstream: () => Promise<string>,
  waitUntil: (p: Promise<unknown>) => void,
): Promise<string> {
  const cache = edgeCache();
  const hit = await cache?.match(copies.fresh);
  if (hit) {
    return hit.text();
  }
  try {
    const body = await upstream();
    if (cache) {
      waitUntil(cache.put(copies.fresh, jsonResponse(body, copies.maxAge)));
      waitUntil(cache.put(copies.stale, jsonResponse(body, STALE_TTL)));
    }
    return body;
  } catch (err) {
    const stale = await cache?.match(copies.stale);
    if (stale) {
      return stale.text();
    }
    throw err;
  }
}

/** The catalog body, or `null` when neither upstream nor the stale edge copy can
 *  produce one. The failure detail goes to the log, never to the caller. */
export async function loadCatalog(
  env: Env | undefined,
  waitUntil: (p: Promise<unknown>) => void,
): Promise<string | null> {
  try {
    return await throughEdge(CATALOG_COPIES, () => fetchUpstream(env), waitUntil);
  } catch (err) {
    report('catalog load failed', err);
    return null;
  }
}
