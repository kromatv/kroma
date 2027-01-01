import { FILES, type KeptFiles, keptFile } from '@kromatv/site-kit/kept-files';
import { PRERENDER_HEADER } from './src/lib/prerender';
import { rollingReleases } from './src/server/downloads';
import { type Assets, lostPage } from './src/server/lost-page';
import { inParts } from './src/server/parts';
import { tvFile } from './src/server/tv-file';
import serverEntry from '@tanstack/react-start/server-entry';
import { paraglideMiddleware } from './src/paraglide/server.js';
import {
  artifactFor,
  type Canary,
  type CanaryBuild,
  isTargetId,
  readLimit,
  readRunId,
  toBuild,
} from './src/server/canary/canary.ts';
import {
  artifactsOf,
  type Env as CanaryEnv,
  isCanaryRun,
  latestRuns,
  signedUrl,
  versionAt,
} from './src/server/canary/github.ts';

interface Env extends CanaryEnv {
  ASSETS: Assets;
  KEPT_FILES: KeptFiles;
}

// Renders a page for the build, which writes it down, and in `vite dev`. In production
// Cloudflare answers with the page that was written, before this script wakes.
// Through paraglide's middleware, which resolves the locale and holds it for
// the request. The ORIGINAL request goes to the handler, not the middleware's
// delocalized one: TanStack Router delocalizes on its own, and handing it the
// rewritten URL makes both ends rewrite and every /fr page 307 to itself.
const renderPage = (request: Request): Promise<Response> =>
  paraglideMiddleware(request, () => serverEntry.fetch(request));

const FILMS = '/reel/';

async function renderRest(
  request: Request,
  pathname: string,
  { ASSETS, KEPT_FILES }: Env,
): Promise<Response> {
  if (pathname.startsWith(FILMS)) {
    return inParts(request, await ASSETS.fetch(request));
  }
  if (pathname.startsWith(FILES)) {
    return keptFile(pathname, KEPT_FILES);
  }
  if (request.headers.has(PRERENDER_HEADER)) {
    return renderPage(request);
  }
  return tvFile(pathname) ?? (await lostPage(request, ASSETS)) ?? renderPage(request);
}

type ExecCtx = { waitUntil(p: Promise<unknown>): void };

const BASE = '/api/canary';

function trimTrailingSlashes(pathname: string): string {
  let end = pathname.length;
  while (pathname[end - 1] === '/') {
    end--;
  }
  return pathname.slice(0, end);
}

// The channel changes only when main does, so a short edge cache absorbs a burst
// of readers on one fan-out rather than repeating it per visitor.
const cacheKey = (limit: number) => `https://kroma-site.cache/canary/${limit}`;
const CACHE_SECONDS = 300;

const edgeCache = (): Cache | undefined =>
  (globalThis as { caches?: { default?: Cache } }).caches?.default;

const json = (data: unknown, status: number, seconds = 0) =>
  new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': seconds > 0 ? `public, max-age=${seconds}` : 'no-store',
    },
  });

async function cached(key: string, ctx: ExecCtx, read: () => Promise<unknown>): Promise<Response> {
  const cache = edgeCache();
  const hit = await cache?.match(key);
  if (hit) {
    return hit;
  }
  const res = json(await read(), 200, CACHE_SECONDS);
  if (cache) {
    ctx.waitUntil(cache.put(key, res.clone()));
  }
  return res;
}

async function canary(env: Env, origin: string, limit: number): Promise<Canary> {
  const runs = await latestRuns(env, limit);
  const resolved = await Promise.all(
    runs.map(async (run) =>
      toBuild(
        run,
        (await artifactsOf(env, run.id)) ?? [],
        await versionAt(env, run.head_sha),
        origin,
      ),
    ),
  );

  const builds = resolved.filter((b): b is CanaryBuild => b !== null);
  return { generatedAt: new Date().toISOString(), builds };
}

async function currentDownloads(request: Request, env: Env, ctx: ExecCtx): Promise<Response> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return json({ error: 'method not allowed' }, 405);
  }
  const key = `${new URL(request.url).origin}/api/downloads/canary.json`;
  try {
    return await cached(key, ctx, () => rollingReleases(env));
  } catch (err) {
    console.error('downloads refresh failed', err);
    return json({ error: 'downloads unavailable' }, 503);
  }
}

// Resolved fresh on every hit rather than read from the cached index: the URL
// GitHub answers with expires in minutes, so a cached redirect is a dead link.
async function download(env: Env, runId: number, target: string): Promise<Response> {
  if (!isTargetId(target)) {
    return json({ error: 'unknown platform' }, 404);
  }
  if (!(await isCanaryRun(env, runId))) {
    return json({ error: 'unknown build' }, 404);
  }

  const artifacts = await artifactsOf(env, runId);
  if (!artifacts) {
    return json({ error: 'unknown build' }, 404);
  }

  const artifact = artifactFor(artifacts, target);
  if (!artifact) {
    return json({ error: 'this build carries no file for that platform' }, 404);
  }

  const location = await signedUrl(env, artifact.id);
  if (!location) {
    return json({ error: 'GitHub declined the download' }, 502);
  }
  return Response.redirect(location, 302);
}

/**
 * The canary channel, served from the site's own origin.
 *
 * Only `/api/*`, the films (`run_worker_first` in wrangler.jsonc) and what the built site
 * does not have reach this script; every page is a prerendered asset Cloudflare serves
 * without running anything.
 * It exists because a run artifact is the one document a public repository
 * still refuses to serve anonymously, so the token has to live somewhere.
 */
export default {
  async fetch(request: Request, env: Env, ctx: ExecCtx): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/api/downloads/canary.json') {
      return currentDownloads(request, env, ctx);
    }
    if (!url.pathname.startsWith(BASE)) {
      return renderRest(request, url.pathname, env);
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return json({ error: 'method not allowed' }, 405);
    }
    const path = trimTrailingSlashes(url.pathname).slice(BASE.length);

    try {
      if (path === '' || path === '/index.json') {
        const limit = readLimit(url.searchParams.get('limit'));
        return await cached(cacheKey(limit), ctx, () => canary(env, `${url.origin}${BASE}`, limit));
      }

      const [, pinned, target] = /^\/dl\/(?:(\d+)\/)?([a-z]+)$/.exec(path) ?? [];
      if (target) {
        const runId = pinned ? readRunId(pinned) : (await latestRuns(env, 1))[0].id;
        return runId ? await download(env, runId, target) : json({ error: 'unknown build' }, 404);
      }
    } catch (err) {
      console.error('canary failed', err);
      return json({ error: 'canary unavailable' }, 503);
    }
    return json({ error: 'not found' }, 404);
  },
};
