import { z } from 'zod';
import type { RequestContext } from '../../core/client';
import { InviteCreated, ResetCreated, User, type UserId, VerificationCreated } from '../accounts';
import { ServerInfo } from '../media';
import type { PlaybackSessionId } from '../playback';
import { backupApi } from './backup';
import { type HomeArrangement, HomeRows } from './home-rows';
import { LogsView } from './logs';
import { type MetricRange, MetricsSnapshot, StorageInfo, Transcodes } from './metrics';
import { adminNotificationsApi } from './notifications';
import { restrictionsApi } from './restrictions';
import { SettingsView } from './settings';
import { Activity, HistoryStats, MostWatched, PlaybackSession, PlaysPage, TopUser } from './stats';
import { UpdateStatus, type UpdateTarget } from './updates';
import { AdminOverview, type AdminUserPatch, AdminUsers, type NewKidsProfile } from './users';

const HOME_ROWS_PATH = '/admin/home/rows';
const Sessions = z.object({ sessions: z.array(PlaybackSession) });
const CreatedUser = z.object({ user: User });
const Freed = z.object({ freedBytes: z.number() });
const MetadataReset = z.object({ items: z.number(), shows: z.number() });
const SettingsWritten = z.object({ updated: z.array(z.string()) });
/** `asked`: the address has not allowed this server yet, so the relay's question went out and not
 * the probe. */
const SmtpProbe = z.object({ sentTo: z.string(), asked: z.boolean().optional() });
const Viewers = z.object({ users: z.array(TopUser) });

interface HistoryWindow {
  days?: number;
  kind?: string;
  user?: UserId;
}

/** The admin console: server identity, live sessions, metrics and storage,
 * accounts, settings, and the watch statistics behind the dashboard. */
export default function adminApi(ctx: RequestContext) {
  return {
    backup: backupApi(ctx),
    notifications: adminNotificationsApi(ctx),
    restrictions: restrictionsApi(ctx),

    server: () => ctx.get('/admin/server', ServerInfo),

    updates: () => ctx.get('/admin/updates', UpdateStatus),
    checkUpdates: () => ctx.post('/admin/updates/check', UpdateStatus),
    installUpdate: (target: UpdateTarget) =>
      ctx.post('/admin/updates/install', UpdateStatus, { body: target }),
    /** Answers before the server stops. Refused where `UpdateStatus.restartable` is false and while
     * an update is applied. */
    restartServer: () => ctx.post('/admin/server/restart'),

    status: () => ctx.get('/status', Activity),

    sessions: () => ctx.get('/admin/sessions', Sessions),

    /** An empty `message` gives the client's own words. */
    terminateSession: (id: PlaybackSessionId, message?: string) =>
      ctx.post('/admin/sessions/:id/stop', { params: { id }, body: { message: message ?? '' } }),

    /** `live` is the rolling window; anything else comes from the samples the server kept. */
    metrics: (range: MetricRange = 'live') =>
      ctx.get('/admin/metrics', MetricsSnapshot, { query: { range } }),

    /** Every remux running now, its hardware, and whether it keeps ahead of the player. */
    transcodes: () => ctx.get('/admin/transcodes', Transcodes),

    storage: () => ctx.get('/admin/storage', StorageInfo),

    /** Requires `settings.manage`. */
    clearCache: () => ctx.post('/admin/cache/clear', Freed),

    /** The next enrichment fetches everything again. Requires `settings.manage`. */
    resetMetadata: () => ctx.post('/admin/cache/reset-metadata', MetadataReset),

    users: () => ctx.get('/admin/users', AdminUsers),

    updateUser: (id: UserId, patch: AdminUserPatch) =>
      ctx.patch('/admin/users/:id', { params: { id }, body: patch }),

    deleteUser: (id: UserId) => ctx.delete('/admin/users/:id', { params: { id } }),

    createKids: (profile: NewKidsProfile) =>
      ctx.post('/admin/kids', CreatedUser, { body: profile }),

    /** `code` is shown once, for the owner to read out. Requires `users.manage`. Throws
     * `KromaApiError` 409 for an account that waits on an invitation. */
    resetUser: (id: UserId) => ctx.post('/admin/users/:id/reset', ResetCreated, { params: { id } }),

    /** The invitation before it stops working. Requires `users.manage`. Throws `KromaApiError` 409
     * for an account somebody already signs in to. */
    inviteUser: (id: UserId, opts?: { expiresInDays?: number }) =>
      ctx.post('/admin/users/:id/invitation', InviteCreated, { params: { id }, body: opts ?? {} }),

    /** Remembered devices ask for the account's password on the next switch. Requires
     * `users.manage`. */
    clearUserPin: (id: UserId) => ctx.delete('/admin/users/:id/pin', { params: { id } }),

    /** No code: reaching the mailbox is the proof. Requires `users.manage`. Throws `KromaApiError`
     * 409 for an account that waits on an invitation. */
    sendEmailVerification: (id: UserId) =>
      ctx.post('/admin/users/:id/email-verification', VerificationCreated, { params: { id } }),

    settings: (view: string) => ctx.get('/admin/settings', SettingsView, { query: { view } }),

    homeRows: () => ctx.get(HOME_ROWS_PATH, HomeRows),

    /** Replaces the whole arrangement, for every account on every app. */
    arrangeHome: (arrangement: HomeArrangement) =>
      ctx.put(HOME_ROWS_PATH, HomeRows, { body: arrangement }),

    /** Resolves with the keys actually written. */
    updateSettings: (patch: Record<string, unknown>) =>
      ctx.put('/admin/settings', SettingsWritten, { body: patch }),

    /** Goes to the caller's own address, with the saved SMTP settings. */
    testSmtp: () => ctx.post('/admin/settings/smtp-test', SmtpProbe),

    /** Until the owner has allowed this server at the relay, its question goes out instead and the
     * answer says `asked`. */
    testRelay: () => ctx.post('/admin/settings/relay-test', SmtpProbe),

    overview: () => ctx.get('/admin/stats/overview', AdminOverview),

    topUsers: (days = 7) => ctx.get('/admin/stats/top-users', Viewers, { query: { days } }),

    /** One column per kind of media. */
    mostWatched: (opts: { days?: number; user?: UserId } = {}) =>
      ctx.get('/admin/stats/most-watched', MostWatched, {
        query: { days: opts.days ?? 30, user: opts.user },
      }),

    /** `kind` and `user` narrow it; a bare number is the window in days. */
    history: (opts: number | HistoryWindow = 28) => {
      const window = typeof opts === 'number' ? { days: opts } : opts;
      return ctx.get('/admin/stats/history', HistoryStats, {
        query: { ...window, days: window.days ?? 28 },
      });
    },

    /** Newest first. `sort` is a column and `:asc` or `:desc`. */
    plays: (
      opts: {
        days?: number;
        user?: UserId;
        library?: string;
        /** An item or show id, for one title's own history. */
        item?: string;
        sort?: string;
        limit?: number;
        offset?: number;
      } = {},
    ) => ctx.get('/admin/stats/plays', PlaysPage, { query: { ...opts, days: opts.days ?? 30 } }),

    /** Newest last. `level` is a minimum, `source` is `core` or a module's id, and `q` ignores
     * case. */
    logs: (opts: { level?: string; source?: string; q?: string; limit?: number } = {}) =>
      ctx.get('/admin/logs', LogsView, { query: opts }),
  };
}

declare module '../../core/client' {
  interface Domains {
    admin: ReturnType<typeof adminApi>;
  }
}
