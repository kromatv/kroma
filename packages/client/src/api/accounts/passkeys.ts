import { z } from 'zod';
import { adoptMediaTicket, type RequestContext } from '../../core/http';
import { CeremonyId, type PasskeyId } from './ids';
import { AuthResult, PasskeyInfo } from './schemas';

/** Opaque WebAuthn ceremony payloads. Their shape is defined by the platform
 * (`navigator.credentials`), not by us: the web layer converts the binary fields
 * to and from `ArrayBuffer` around these. */
export const WebAuthnOptions = z.object({ publicKey: z.record(z.string(), z.unknown()) });
export type WebAuthnOptions = z.infer<typeof WebAuthnOptions>;
export type WebAuthnCredential = Record<string, unknown>;

/** What a ceremony start hands back: echo `ceremonyId` to the matching finish. */
export const WebAuthnCeremony = z.object({ ceremonyId: CeremonyId, options: WebAuthnOptions });
export type WebAuthnCeremony = z.infer<typeof WebAuthnCeremony>;

/** Passkeys: the WebAuthn registration and passwordless sign-in ceremonies. */
export function passkeysApi(ctx: RequestContext) {
  return {
    list: () => ctx.get('/auth/me/passkeys', PasskeyInfo.array()),

    delete: (id: PasskeyId) => ctx.delete('/auth/me/passkeys/:id', { params: { id } }),

    /** `options` feeds `navigator.credentials.create`. */
    registerStart: () => ctx.post('/auth/me/passkeys/register/start', WebAuthnCeremony),

    registerFinish: (body: {
      ceremonyId: CeremonyId;
      name: string;
      credential: WebAuthnCredential;
    }) => ctx.post('/auth/me/passkeys/register/finish', PasskeyInfo, { body }),

    /** Public. `options` feeds `navigator.credentials.get`, and the browser lets the person pick
     * the account. */
    authStart: () => ctx.post('/auth/passkeys/authenticate/start', WebAuthnCeremony),

    /** Public. Answers what a password login does. */
    authFinish: (body: { ceremonyId: CeremonyId; credential: WebAuthnCredential }) =>
      adoptMediaTicket(ctx, ctx.post('/auth/passkeys/authenticate/finish', AuthResult, { body })),
  };
}
