import type { RequestContext } from '../../core/client';
import { type FlagAudience, FlagList } from './schemas';

/** The features of the server an owner turns on and off. What the signed-in
 * account has is on its `User`, and needs no call. */
export default function flagsApi(ctx: RequestContext) {
  return {
    list: () => ctx.get('/admin/flags', FlagList),

    /** Every signed-in app hears of it over `/api/events`. */
    choose: (key: string, audience: FlagAudience) =>
      ctx.put('/admin/flags/:key', { params: { key }, body: audience }),
  };
}

declare module '../../core/client' {
  interface Domains {
    flags: ReturnType<typeof flagsApi>;
  }
}
