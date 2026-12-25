import { z } from 'zod';
import type { RequestContext } from '../../core/http';
import { SealAnswer, type SealBody, type SubscribeBody } from './schemas';

const PushKey = z.object({ publicKey: z.string(), subscribed: z.boolean() });
const Delivered = z.object({ delivered: z.number() });

/** Web Push and the native transports, from this device's side. */
export function pushApi(ctx: RequestContext) {
  return {
    /** The VAPID key, made on the first call. */
    key: () => ctx.get('/push/key', PushKey),

    /** The same endpoint is updated and moves to the calling account. Without a `sealOffer` its
     * pushes go unsealed. */
    subscribe: (body: SubscribeBody) => ctx.post('/push/subscribe', SealAnswer, { body }),

    /** Changes only what this account's own endpoint is sealed with. */
    seal: (body: SealBody) => ctx.post('/push/seal', SealAnswer, { body }),

    unsubscribe: (endpoint: string) => ctx.delete('/push/subscribe', { body: { endpoint } }),

    test: () => ctx.post('/push/test', Delivered),
  };
}
