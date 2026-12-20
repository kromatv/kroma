import type { RequestContext } from '../../core/client';
import { DirectOffer, ServerTime } from './schemas';

/** The server's own reach and clock: how a client on its network can talk to it
 * directly, and what time it is there. */
export default function serverApi(ctx: RequestContext) {
  return {
    /** Always asked on the base the client was configured with: the answer is
     * what decides whether another base is worth trying. */
    direct: (opts?: { signal?: AbortSignal }) =>
      ctx.get('/server/direct', DirectOffer, { canonical: true, signal: opts?.signal }),

    /** One reading of the server's clock. Asked on the route in use, whose round
     * trip is the one a player's timing depends on. */
    time: (opts?: { signal?: AbortSignal }) => ctx.get('/server/time', ServerTime, opts),
  };
}

declare module '../../core/client' {
  interface Domains {
    server: ReturnType<typeof serverApi>;
  }
}
