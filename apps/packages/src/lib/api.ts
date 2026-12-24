import { wantsPage } from '@kromatv/site-kit/wants-page';
import { type Catalog, type Env, loadCatalog } from '#site/lib/catalog';
import { type Asked, FEEDS, type Feed } from '#site/lib/feeds';
import { iconResponse } from '#site/lib/icon';

export type ExecCtx = { waitUntil(p: Promise<unknown>): void };

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' },
  });

interface Visit extends Asked {
  env: Env;
  ctx: ExecCtx;
}

// `/favicon.svg` is a static asset, which the platform answers before this
// worker runs. `.ico` is only ever requested by a client that ignored the
// `<link rel="icon">` in the page, so point it at the real file rather than
// keeping a second copy of the mark inlined here to serve under a name that
// is not its format.
const favicon = ({ url }: Visit) => Response.redirect(new URL('/favicon.svg', url), 301);

const ASSETS = new Map<string, (visit: Visit) => Response | Promise<Response>>([
  ['/ping', () => new Response('pong')],
  ['/icon.png', ({ url, env, ctx }) => iconResponse(url, env, (p) => ctx.waitUntil(p))],
  ['/favicon.ico', favicon],
]);

// DSM's add-source probe sends a browser-like Accept with no arch/unique params,
// and answering it with HTML makes DSM parse the page as JSON and fail silently.
const isBrowser = ({ request, url }: Asked): boolean =>
  request.method === 'GET' &&
  wantsPage(request.headers) &&
  !url.searchParams.has('arch') &&
  !url.searchParams.has('unique');

async function answer(feed: Feed, visit: Visit): Promise<Response> {
  let catalog: Catalog;
  try {
    catalog = await loadCatalog(visit.env, (p) => visit.ctx.waitUntil(p));
  } catch (error) {
    console.error('catalog load failed', error);
    return json({ packages: [], error: 'catalog unavailable' }, 503);
  }
  return json(await feed(catalog, visit));
}

async function feedResponse(path: string, visit: Visit): Promise<Response | null> {
  if (path === '/' && isBrowser(visit)) {
    return Response.redirect(`${visit.url.origin}/browse`, 302);
  }
  const feed = FEEDS.get(path);
  return feed ? await answer(feed, visit) : null;
}

/**
 * Everything that is not a page: DSM's Package Center feed, the JSON mirrors,
 * the icon and the favicon. Returns `null` when the request should fall through
 * to the rendered site.
 */
export async function machineResponse(
  request: Request,
  env: Env,
  ctx: ExecCtx,
): Promise<Response | null> {
  const url = new URL(request.url);
  const visit = { request, url, env, ctx };
  const path = url.pathname.replace(/(^|[^/])\/+$/, '$1') || '/';
  const asset = await ASSETS.get(path)?.(visit);
  return asset ?? feedResponse(path, visit);
}
