import { z } from 'zod';
import { DEFAULT_REPO, type Env, edgeCache, githubHeaders } from '#site/lib/source';

// One page of releases covers a long stretch of module history: a module only
// cuts a release when its own bytes change.
const CACHE_KEY = 'https://kroma-modules.cache/history-index';
const CACHE_TTL = 21600;

const Release = z.object({
  tag_name: z.string(),
  published_at: z.string().nullish(),
  assets: z
    .array(z.object({ name: z.string(), browser_download_url: z.string(), size: z.number() }))
    .default([])
    .catch([]),
});

export const VersionRow = z.object({
  version: z.string(),
  /** The release tag holding this version's bundles: `<module-id>@<version>`. */
  tag: z.string(),
  publishedAt: z.string().nullable(),
  url: z.string().nullable(),
  size: z.number().nullable(),
});
export type VersionRow = z.infer<typeof VersionRow>;

const Index = z.record(z.string(), z.array(VersionRow));
type Index = z.infer<typeof Index>;

// A tag naming no module and version is a server release, or the rolling catalog one.
function versionOf(tag: string): { id: string; version: string } | null {
  const at = tag.lastIndexOf('@');
  const version = tag.slice(at + 1);
  return at > 0 && version ? { id: tag.slice(0, at), version } : null;
}

function rowOf(release: z.infer<typeof Release>, version: string): VersionRow {
  const bundle = release.assets.find(({ name }) => name.endsWith('.kmod'));
  return {
    version,
    tag: release.tag_name,
    publishedAt: release.published_at ?? null,
    url: bundle?.browser_download_url ?? null,
    size: bundle?.size ?? null,
  };
}

/** Every module version ever released, keyed by module id. Each version is its
 *  own release (`<module-id>@<version>`), so the tag list is the history. */
export function foldReleases(releases: z.infer<typeof Release>[]): Index {
  const index: Index = {};
  for (const release of releases) {
    const named = versionOf(release.tag_name);
    if (named) {
      const { id, version } = named;
      index[id] = [...(index[id] ?? []), rowOf(release, version)];
    }
  }
  return index;
}

async function buildIndex(env: Env): Promise<Index> {
  const repo = env.GITHUB_REPO || DEFAULT_REPO;
  const res = await fetch(`https://api.github.com/repos/${repo}/releases?per_page=100`, {
    headers: { ...githubHeaders(env), accept: 'application/vnd.github+json' },
  });
  if (!res.ok) {
    throw new Error(`releases ${res.status}`);
  }
  const parsed = z.array(Release).safeParse(await res.json());
  // GitHub lists releases newest first, which is the order the page wants.
  return parsed.success ? foldReleases(parsed.data) : {};
}

async function cachedIndex(cache: Cache | undefined): Promise<Index | undefined> {
  const hit = await cache?.match(CACHE_KEY);
  return Index.safeParse(await hit?.json().catch(() => null)).data;
}

const indexResponse = (index: Index): Response =>
  new Response(JSON.stringify(index), {
    headers: { 'content-type': 'application/json', 'cache-control': `max-age=${CACHE_TTL}` },
  });

/**
 * Every released version of `id`, newest first. Empty when GitHub cannot be
 * reached.
 */
export async function moduleHistory(
  env: Env,
  waitUntil: (p: Promise<unknown>) => void,
  id: string,
): Promise<VersionRow[]> {
  const cache = edgeCache();
  const cached = await cachedIndex(cache);
  if (cached) {
    return cached[id] ?? [];
  }
  try {
    const index = await buildIndex(env);
    if (cache && Object.keys(index).length > 0) {
      waitUntil(cache.put(CACHE_KEY, indexResponse(index)));
    }
    return index[id] ?? [];
  } catch (error) {
    console.error('history load failed', error);
    return [];
  }
}
