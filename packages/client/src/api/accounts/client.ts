import { z } from 'zod';
import type { RequestContext } from '../../core/client';
import { adoptMediaTicket } from '../../core/http';
import type { InviteToken, SessionId } from './ids';
import { AvatarCatalogue } from './avatars';
import { kidsApi } from './kids';
import { ratingsApi } from './maturity';
import { passkeysApi } from './passkeys';
import { quickConnectApi } from './quick-connect';
import {
  type AccountPatch,
  AccountDeletion,
  AuthConfig,
  AuthResult,
  Invite,
  InviteCheck,
  InviteCreated,
  InviteMailed,
  type Permission,
  PublicUser,
  ResetCheck,
  SessionInfo,
  SessionResult,
  User,
} from './schemas';

const Me = z.object({ user: User });
const AvatarUploaded = z.object({ avatarUrl: z.string() });

/** Accounts, sessions, invitations and profile/PIN. */
export default function accountsApi(ctx: RequestContext) {
  return {
    kids: kidsApi(ctx),
    passkeys: passkeysApi(ctx),
    quickConnect: quickConnectApi(ctx),
    ratings: ratingsApi(ctx),

    /** After the owner's account, `inviteToken` is required. The caller keeps the token, then calls
     * `setAuthToken`. */
    register: (email: string, username: string, password: string, inviteToken?: InviteToken) =>
      adoptMediaTicket(
        ctx,
        ctx.post('/auth/register', AuthResult, {
          auth: 'public',
          body: { email, username, password, inviteToken },
        }),
      ),

    login: (identifier: string, password: string) =>
      adoptMediaTicket(
        ctx,
        ctx.post('/auth/login', AuthResult, {
          auth: 'public',
          body: { email: identifier, password },
        }),
      ),

    /** `pin` is needed on the first exchange of a locked profile; a silent refresh leaves it out.
     * Throws `KromaApiError` 401 for a missing PIN or a dead access token. */
    exchangeToken: (accessToken: string, pin?: string) =>
      adoptMediaTicket(
        ctx,
        ctx.post('/auth/token', SessionResult, { auth: 'public', body: { accessToken, pin } }),
      ),

    /** The next exchange asks for the PIN again. */
    relock: (accessToken: string) =>
      ctx.post('/auth/relock', { auth: 'public', body: { accessToken } }),

    /** Ends the session on the server and revokes the device's access token. */
    logout: async (accessToken?: string) => {
      ctx.setMediaTicket(undefined);
      await ctx.post('/auth/logout', { body: { accessToken } });
    },

    me: () => ctx.get('/auth/me', Me),

    /** Sends only the keys present. */
    update: (patch: AccountPatch) => ctx.patch('/auth/me', Me, { body: patch }),

    /** Follows the account to its other devices. `null` clears it. */
    updateLanguage: (language: string | null) => ctx.patch('/auth/me', Me, { body: { language } }),

    /** Throws `KromaApiError` 401 for a wrong current password, 400 for one too short. */
    changePassword: (current: string, next: string) =>
      ctx.patch('/auth/me/password', { body: { current, next } }),

    /** What deleting the signed-in account asks of the person. */
    deletion: () => ctx.get('/auth/me/deletion', AccountDeletion),

    /** Delete the signed-in account with everything the server kept of it.
     * `password` is needed where {@link deletion} says so. Throws
     * `KromaApiError` 401 on a wrong one, 409 for the server's only admin. */
    deleteMe: (password?: string) => ctx.delete('/auth/me', { body: { password } }),

    /** Public: whether the profiles are listed and whether an account exists yet. */
    config: (opts?: { signal?: AbortSignal }) =>
      ctx.get('/auth/config', AuthConfig, { auth: 'public', ...opts }),

    /** Public, without emails. Empty when the `publicUserList` setting is off. */
    users: () => ctx.get('/users', PublicUser.array()),

    /** Throws `KromaApiError` 401 for a wrong PIN, 429 once locked out, with `retryAfter` in
     * seconds. */
    verifyPin: (pin: string) => ctx.post('/auth/pin/verify', { body: { pin } }),

    /** `current` is required when a PIN is already set. */
    setPin: (pin: string, current?: string) =>
      ctx.patch('/auth/me/pin', Me, { body: { pin, current } }),

    clearPin: (current: string) => ctx.delete('/auth/me/pin', Me, { body: { current } }),

    /** For a forgotten PIN: the account's password proves who is asking. */
    clearPinWithPassword: (password: string) =>
      ctx.delete('/auth/me/pin', Me, { body: { password } }),

    /** Public: a person picks one before their account exists. */
    avatars: () => ctx.get('/avatars', AvatarCatalogue, { auth: 'public' }),

    uploadAvatar: (file: Blob) => ctx.upload('/users/avatar', file, AvatarUploaded),

    sessions: () => ctx.get('/auth/me/sessions', SessionInfo.array()),

    revokeSession: (id: SessionId) => ctx.delete('/auth/me/sessions/:id', { params: { id } }),

    revokeOtherSessions: () => ctx.delete('/auth/me/sessions'),

    checkReset: (token: string) => ctx.get('/auth/reset/:token', ResetCheck, { params: { token } }),

    /** `code` is the one the owner reads out. Throws `KromaApiError` 400 when invalid or locked. */
    redeemReset: (token: string, code: string, password: string) =>
      ctx.post('/auth/reset', { body: { token, code, password } }),

    /** Always succeeds, so nobody learns who has an account. Throttled per address. */
    requestReset: (identifier: string) => ctx.post('/auth/reset-request', { body: { identifier } }),

    checkEmailVerification: (token: string) =>
      ctx.get('/auth/verify-email/:token', ResetCheck, { params: { token } }),

    /** Throws `KromaApiError` 400 when unknown, expired, used, or when the address has changed
     * since. */
    confirmEmailVerification: (token: string) =>
      ctx.post('/auth/verify-email', { body: { token } }),

    invites: () => ctx.get('/invites', Invite.array()),

    createInvite: (opts?: { permissions?: Permission[]; expiresInDays?: number }) =>
      ctx.post('/invites', InviteCreated, { body: opts ?? {} }),

    /** Public. The invitation of an account that waits also names that account. */
    checkInvite: (token: InviteToken) =>
      ctx.get('/invites/:token', InviteCheck, { params: { token } }),

    revokeInvite: (token: InviteToken) => ctx.delete('/invites/:token', { params: { token } }),

    /** Written in `locale`, else in the caller's language. Throws `KromaApiError` 400 for a bad
     * address, 404 for an unknown invitation, 409 for one spent or expired, and 502 when the mail
     * could not leave. */
    mailInvite: (token: InviteToken, mail: { to: string; locale?: string }) =>
      ctx.post('/invites/:token/mail', InviteMailed, { params: { token }, body: mail }),
  };
}

declare module '../../core/client' {
  interface Domains {
    accounts: ReturnType<typeof accountsApi>;
  }
}
