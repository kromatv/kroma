import type { RequestContext } from '../../core/client';
import { DirectOffer, ServerTime } from './schemas';

/** The server's own reach and clock: how a client on its network can talk to it
 * directly, and what time it is there. */
export default function serverApi(ctx: RequestContext) {
  return {
    /** Always on the configured base: the answer decides whether another one is worth trying. */
    direct: (opts?: { signal?: AbortSignal }) =>
      ctx.get('/server/direct', DirectOffer, { canonical: true, signal: opts?.signal }),

    /** On the route in use, whose round trip a player's timing depends on. */
    time: (opts?: { signal?: AbortSignal }) => ctx.get('/server/time', ServerTime, opts),
  };
}

declare module '../../core/client' {
  interface Domains {
    server: ReturnType<typeof serverApi>;
  }
}
