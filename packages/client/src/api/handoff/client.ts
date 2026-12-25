import type { RequestContext } from '../../core/client';
import { adoptMediaTicket } from '../../core/http';
import { PairingStatus } from '../accounts';
import type { HandoffHandle } from './ids';
import {
  type HandoffAnnounce,
  HandoffBeacon,
  HandoffDevice,
  type HandoffEvidence,
} from './schemas';

export default function handoffApi(ctx: RequestContext) {
  return {
    /** Public: the device has no account yet. Answers the handle a phone grants against and the
     * secret to poll with. */
    announce: (body: HandoffAnnounce) =>
      ctx.post('/handoff/announce', HandoffBeacon, { auth: 'public', body }),

    leave: (secret: string) => ctx.post('/handoff/leave', { auth: 'public', body: { secret } }),

    /** `pending` until a phone grants it, then the session, once. Polling keeps the beacon listed.
     * A POST, as it changes the beacon and a URL ends up in access logs. */
    poll: (secret: string) =>
      adoptMediaTicket(
        ctx,
        ctx.post('/handoff/poll', PairingStatus, { auth: 'public', body: { secret } }),
      ),

    /** Empty away from the network, which reads the same as none waiting. */
    devices: () => ctx.get('/handoff/devices', HandoffDevice.array()),

    /** Throws `KromaApiError` 400 when a check was needed and none sent, 403 for a wrong one, 429
     * when the tries have run out, and 404 when the television stopped waiting. */
    grant: (handle: HandoffHandle, evidence: HandoffEvidence = {}) =>
      ctx.post('/handoff/grant', { body: { handle, ...evidence } }),
  };
}

declare module '../../core/client' {
  interface Domains {
    handoff: ReturnType<typeof handoffApi>;
  }
}
