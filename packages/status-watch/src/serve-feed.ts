import { logFailure } from '@kromatv/relay-grant';
import type { ServedFeed } from './feed';
import { type Keeper, nowSecs } from './watch';

const HEADERS = {
  'access-control-allow-origin': '*',
  'cache-control': 'public, max-age=15',
  'x-content-type-options': 'nosniff',
};

/** Answers `GET /feed.json` with what this watcher knows, for a page on any host to read. */
export async function serveFeed(request: Request, keeper: Keeper): Promise<Response> {
  if (request.method !== 'GET' || new URL(request.url).pathname !== '/feed.json') {
    return Response.json({ error: 'not found' }, { status: 404 });
  }
  try {
    const feed = await keeper.read();
    return feed
      ? Response.json({ ...feed, now: nowSecs() } satisfies ServedFeed, { headers: HEADERS })
      : Response.json({ error: 'nothing seen yet' }, { status: 503, headers: HEADERS });
  } catch (error_) {
    logFailure('status.feed', error_);
    return Response.json({ error: 'internal error' }, { status: 500, headers: HEADERS });
  }
}
