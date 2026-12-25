import { adoptMediaTicket, KromaApiError, type RequestContext } from '../../core/http';
import { PairingStatus, QuickConnectInit } from './schemas';

const PAIRING_SECRET_HEADER = 'x-kroma-pairing-secret';

function poller(ctx: RequestContext) {
  let legacy = false;
  return async (secret: string): Promise<PairingStatus> => {
    const withQuery = () =>
      adoptMediaTicket(
        ctx,
        ctx.get('/auth/quickconnect/poll', PairingStatus, { auth: 'public', query: { secret } }),
      );
    if (legacy) {
      return withQuery();
    }
    try {
      return await adoptMediaTicket(
        ctx,
        ctx.get('/auth/quickconnect/poll', PairingStatus, {
          auth: 'public',
          headers: { [PAIRING_SECRET_HEADER]: secret },
        }),
      );
    } catch (e) {
      if (!(e instanceof KromaApiError) || e.status !== 400) {
        throw e;
      }
      const status = await withQuery();
      legacy = true;
      return status;
    }
  };
}

/** Quick Connect: the code a device shows, and the poll that redeems it. */
export function quickConnectApi(ctx: RequestContext) {
  const poll = poller(ctx);
  return {
    /** Pass `prevSecret` when a code expires, so the server revokes the old one at once. */
    initiate: (prevSecret?: string) =>
      ctx.post('/auth/quickconnect/initiate', QuickConnectInit, {
        auth: 'public',
        body: { prevSecret },
      }),

    /** The secret goes in a header, as a URL ends up in every access log. A server too old for that
     * is asked with `?secret=`, once and then always. */
    poll,

    authorize: (code: string) => ctx.post('/auth/quickconnect/authorize', { body: { code } }),
  };
}
