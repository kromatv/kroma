// Live catalog assembly for the dynamic Synology package source: the GitHub Releases list plus
// the `<spk>.info.json` sidecars CI attaches to every .spk, turned into channel-aware catalog
// entries. Publishing a release IS the deploy.

import { cmpEntries, type Entry, type SpkInfo } from '#site/lib/catalog-entry';
import { type GhAsset, type GhRelease, releaseEntries } from '#site/lib/release-entries';

export type Env = {
  GITHUB_REPO?: string;
  GITHUB_TOKEN?: string;
};

export type Catalog = {
  fetchedAt: string;
  repo: string;
  entries: Entry[];
};

export const DEFAULT_REPO = 'kromatv/kroma';
const CACHE_FRESH = 'https://kroma-packages.cache/catalog-fresh';
const CACHE_STALE = 'https://kroma-packages.cache/catalog-stale';
const MAX_SIDECARS = 60;
const PER_PAGE = 100;
const MAX_PAGES = 5;

/** The edge cache this worker runs beside, absent off workerd. */
export const edgeCache = (): Cache | undefined =>
  (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default;

type Held = { at: number; catalog: Catalog };

// Off workerd there is no `caches.default`, and anonymous GitHub allows sixty
// requests an hour. Keyed on the env so a changed binding never answers stale.
const memory = new WeakMap<Env, Held>();

const MEMORY_TTL = 300_000;

function ghHeaders(env: Env): HeadersInit {
  const h: Record<string, string> = {
    'user-agent': 'kroma-package-source-worker',
    accept: 'application/vnd.github+json',
    'x-github-api-version': '2022-11-28',
  };
  if (env.GITHUB_TOKEN) {
    h.authorization = `Bearer ${env.GITHUB_TOKEN}`;
  }
  return h;
}

// A missing or broken sidecar is tolerated: the entry just loses its md5 and description.
async function sidecarInfo(sidecar: GhAsset): Promise<SpkInfo | null> {
  try {
    const res = await fetch(sidecar.browser_download_url, {
      headers: { 'user-agent': 'kroma-package-source-worker' },
    });
    return res.ok ? ((await res.json()) as SpkInfo) : null;
  } catch {
    return null;
  }
}

async function attachSidecar(entry: Entry, releases: GhRelease[]): Promise<void> {
  const release = releases.find((r) => r.tag_name === entry.tag);
  const sidecar = release?.assets.find((a) => a.name === `${entry.spkName}.info.json`);
  if (sidecar) {
    entry.info = await sidecarInfo(sidecar);
  }
}

async function fetchCatalogFromGitHub(env: Env): Promise<Catalog> {
  const repo = env.GITHUB_REPO || DEFAULT_REPO;
  const releases = await fetchReleases(repo, env);
  const entries = releases.flatMap(releaseEntries);
  await Promise.all(entries.slice(0, MAX_SIDECARS).map((e) => attachSidecar(e, releases)));
  entries.sort(cmpEntries);
  return { fetchedAt: new Date().toISOString(), repo, entries };
}

async function fetchReleases(repo: string, env: Env): Promise<GhRelease[]> {
  const releases: GhRelease[] = [];
  for (let page = 1; page <= MAX_PAGES; page++) {
    const paged = page === 1 ? '' : `&page=${page}`;
    const res = await fetch(
      `https://api.github.com/repos/${repo}/releases?per_page=${PER_PAGE}${paged}`,
      { headers: ghHeaders(env) },
    );
    if (!res.ok) {
      throw new Error(`GitHub releases API ${res.status}`);
    }
    const batch = (await res.json()) as GhRelease[];
    releases.push(...batch);
    if (batch.length < PER_PAGE) {
      break;
    }
  }
  return releases;
}

const heldInMemory = (held: Held | undefined): Catalog | undefined =>
  held && Date.now() - held.at < MEMORY_TTL ? held.catalog : undefined;

async function edgeCopy(cache: Cache | undefined, key: string): Promise<Catalog | undefined> {
  const hit = await cache?.match(key);
  return hit ? ((await hit.json()) as Catalog) : undefined;
}

/** 5-minute edge cache, refreshed inline on miss; a week-long stale copy answers
 * if GitHub is down or rate-limits the anonymous fetch. */
export async function loadCatalog(
  env: Env,
  waitUntil: (p: Promise<unknown>) => void,
): Promise<Catalog> {
  const cache = edgeCache();
  const held = memory.get(env);
  const kept = cache ? await edgeCopy(cache, CACHE_FRESH) : heldInMemory(held);
  if (kept) {
    return kept;
  }
  try {
    const catalog = await fetchCatalogFromGitHub(env);
    const body = JSON.stringify(catalog);
    memory.set(env, { at: Date.now(), catalog });
    if (cache) {
      waitUntil(cache.put(CACHE_FRESH, jsonResponse(body, 300)));
      waitUntil(cache.put(CACHE_STALE, jsonResponse(body, 604800)));
    }
    return catalog;
  } catch (error) {
    const stale = (await edgeCopy(cache, CACHE_STALE)) ?? held?.catalog;
    if (stale) {
      return stale;
    }
    throw error;
  }
}

function jsonResponse(body: string, maxAge: number): Response {
  return new Response(body, {
    headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${maxAge}` },
  });
}
