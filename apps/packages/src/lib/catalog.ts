// Live catalog assembly for the dynamic Synology package source: the latest GitHub release and the
// rolling canary, plus the `<spk>.info.json` sidecars CI attaches to every .spk, turned into
// channel-aware catalog entries. Publishing a release IS the deploy.

import { cmpEntries, type Entry, type SpkInfo } from '#site/lib/catalog-entry';
import { type GhAsset, type GhRelease, releaseEntries } from '#site/lib/release-entries';

export type Env = {
  GITHUB_REPO?: string;
  GITHUB_TOKEN?: string;
  ASSETS?: { fetch(url: string): Promise<Response> };
};

export type Catalog = {
  fetchedAt: string;
  repo: string;
  entries: Entry[];
};

export const DEFAULT_REPO = 'kromatv/kroma';
const CACHE_FRESH = 'https://kroma-packages.cache/2/catalog-fresh';
const CACHE_STALE = 'https://kroma-packages.cache/2/catalog-stale';
const DEPLOYED = 'https://packages.kroma.tv/catalog-at-deploy.json';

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

/** The catalog as GitHub lists it now. Throws rather than answer with one that offers nothing. */
export async function fetchCatalog(env: Env): Promise<Catalog> {
  const repo = env.GITHUB_REPO || DEFAULT_REPO;
  const releases = await fetchReleases(repo, env);
  const entries = releases.flatMap(releaseEntries);
  if (entries.length === 0) {
    throw new Error(`${repo} has no release with a package`);
  }
  await Promise.all(entries.map((entry) => attachSidecar(entry, releases)));
  entries.sort(cmpEntries);
  return { fetchedAt: new Date().toISOString(), repo, entries };
}

async function fetchRelease(url: string, env: Env): Promise<GhRelease | null> {
  const res = await fetch(url, { headers: ghHeaders(env) });
  if (res.status === 404) {
    return null;
  }
  if (!res.ok) {
    throw new Error(`GitHub releases API ${res.status}`);
  }
  return (await res.json()) as GhRelease;
}

// Asked for by name: every module version is a release too, and hundreds of them come before a
// server release in GitHub's list.
async function fetchReleases(repo: string, env: Env): Promise<GhRelease[]> {
  const releases = `https://api.github.com/repos/${repo}/releases`;
  const found = await Promise.all([
    fetchRelease(`${releases}/latest`, env),
    fetchRelease(`${releases}/tags/canary`, env),
  ]);
  return found.filter((release) => release !== null);
}

const readCatalog = async (res: Response | undefined): Promise<Catalog | null> =>
  res?.ok ? ((await res.json()) as Catalog) : null;

async function newestCopy(env: Env): Promise<Catalog | undefined> {
  const copies = await Promise.all([
    edgeCache()?.match(CACHE_STALE).then(readCatalog),
    env.ASSETS?.fetch(DEPLOYED).then(readCatalog),
  ]);
  return [...copies, memory.get(env)?.catalog]
    .flatMap((copy) => copy ?? [])
    .sort((a, b) => b.fetchedAt.localeCompare(a.fetchedAt))[0];
}

const heldInMemory = (held: Held | undefined): Catalog | undefined =>
  held && Date.now() - held.at < MEMORY_TTL ? held.catalog : undefined;

/** 5-minute edge cache, refreshed inline on miss. When GitHub is down or refuses, which it does to
 * most tokenless requests from Cloudflare, the newest copy answers: this location's own, kept a
 * week, or the one the last deploy built in. */
export async function loadCatalog(
  env: Env,
  waitUntil: (p: Promise<unknown>) => void,
): Promise<Catalog> {
  const cache = edgeCache();
  const kept = cache
    ? await readCatalog(await cache.match(CACHE_FRESH))
    : heldInMemory(memory.get(env));
  if (kept) {
    return kept;
  }
  try {
    const catalog = await fetchCatalog(env);
    const body = JSON.stringify(catalog);
    memory.set(env, { at: Date.now(), catalog });
    if (cache) {
      waitUntil(cache.put(CACHE_FRESH, jsonResponse(body, 300)));
      waitUntil(cache.put(CACHE_STALE, jsonResponse(body, 604800)));
    }
    return catalog;
  } catch (error) {
    const copy = await newestCopy(env);
    if (copy) {
      return copy;
    }
    throw error;
  }
}

function jsonResponse(body: string, maxAge: number): Response {
  return new Response(body, {
    headers: { 'content-type': 'application/json', 'cache-control': `public, max-age=${maxAge}` },
  });
}
