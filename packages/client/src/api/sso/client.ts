import type { RequestContext } from '../../core/client';
import { adoptMediaTicket } from '../../core/http';
import type { InviteToken } from '../accounts/ids';
import type { IdentityId, JoinRequestId, ProviderId } from './ids';
import {
  Discovered,
  type FlowKeys,
  type FlowReturn,
  FlowResult,
  FlowStarted,
  IdentityInfo,
  type JoinApproval,
  JoinApproved,
  JoinRequests,
  SignInAdmin,
  type SignInSave,
} from './schemas';

/** Signing in through an OpenID Connect provider, and the admin's side of it. */
export default function ssoApi(ctx: RequestContext) {
  return {
    /** Public. `invite` for a person who arrived on an invitation. */
    start: (provider: ProviderId, options: { invite?: InviteToken; from?: FlowReturn } = {}) =>
      ctx.post('/auth/sso/start', FlowStarted, {
        auth: 'public',
        body: { provider, invite: options.invite, ...options.from },
      }),

    /** Public. A sign-in answers what a password login does, under `status: 'signedIn'`. Rejects
     * with a 404 for a flow that lapsed or was collected, and for wrong keys. */
    finish: (keys: FlowKeys) =>
      adoptMediaTicket(
        ctx,
        ctx.post('/auth/sso/finish', FlowResult, { auth: 'public', body: keys }),
      ),

    /** For a flow that ended without an account. */
    claim: (keys: FlowKeys) => ctx.post('/auth/sso/claim', { body: keys }),

    identities: () => ctx.get('/auth/me/identities', IdentityInfo.array()),

    link: (provider: ProviderId, from?: FlowReturn) =>
      ctx.post('/auth/me/identities', FlowStarted, { body: { provider, ...from } }),

    /** Rejects with a 409 when it is the account's last way to sign in. */
    unlink: (id: IdentityId) => ctx.delete('/auth/me/identities/:id', { params: { id } }),

    /** Secrets are never returned. */
    config: () => ctx.get('/admin/sign-in', SignInAdmin),

    /** Rejects with a 409 when passwords would go off with no live provider. */
    save: (body: SignInSave) => ctx.put('/admin/sign-in', { body }),

    /** Never rejects for a bad address: it answers `{ ok: false, reason }`. */
    discover: (issuer: string) =>
      ctx.post('/admin/sign-in/discover', Discovered, { body: { issuer } }),

    /** The provider goes live once the test comes back verified. */
    test: (provider: ProviderId, from?: FlowReturn) =>
      ctx.post('/admin/sign-in/test', FlowStarted, { body: { provider, ...from } }),

    joinRequests: () => ctx.get('/admin/join-requests', JoinRequests),

    approve: (id: JoinRequestId, approval: JoinApproval) =>
      ctx.post('/admin/join-requests/:id/approve', JoinApproved, {
        params: { id },
        body: approval,
      }),

    /** Its identity cannot ask again until it is forgotten. */
    decline: (id: JoinRequestId) =>
      ctx.post('/admin/join-requests/:id/decline', { params: { id } }),

    forget: (id: JoinRequestId) => ctx.delete('/admin/join-requests/:id', { params: { id } }),
  };
}

declare module '../../core/client' {
  interface Domains {
    sso: ReturnType<typeof ssoApi>;
  }
}
