import type { RequestContext } from '../../core/client';
import { DirectOffer, ServerAddress, ServerTime } from './schemas';

/** The server's own reach and clock: how a client on its network can talk to it
 * directly, where it answers from anywhere, and what time it is there. */
export default function serverApi(ctx: RequestContext) {
  return {
    /** Always on the configured base: the answer decides whether another one is worth trying. */
    direct: (opts?: { signal?: AbortSignal }) =>
      ctx.get('/server/direct', DirectOffer, { canonical: true, signal: opts?.signal }),

    /** Where the server answers away from home, for a link another device opens. */
    address: (opts?: { signal?: AbortSignal }) => ctx.get('/server/address', ServerAddress, opts),

    /** On the route in use, whose round trip a player's timing depends on. */
    time: (opts?: { signal?: AbortSignal }) => ctx.get('/server/time', ServerTime, opts),
  };
}

declare module '../../core/client' {
  interface Domains {
    server: ReturnType<typeof serverApi>;
  }
}
