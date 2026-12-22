import { networkOf, type RateLimit } from '@kromatv/relay-grant';
import type { MiddlewareHandler } from 'hono';

/** What a Worker counts each network's calls with. */
export interface PaceEnv {
  CALLER_LIMIT: RateLimit;
}

/** The middleware that refuses a network which calls too often. */
export const atPace: MiddlewareHandler<{ Bindings: PaceEnv }> = async (c, next) => {
  const key = networkOf(c.req.header('cf-connecting-ip') ?? 'unknown');
  const { success } = await c.env.CALLER_LIMIT.limit({ key });
  return success ? next() : c.json({ error: 'too-many-requests' }, 429);
};
