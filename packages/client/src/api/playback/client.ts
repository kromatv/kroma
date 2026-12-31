import type { RequestContext } from '../../core/client';
import { ContinueItem, type ItemId, MediaItem, ProgressEntry, type ShowId, UpNext } from '../media';
import type { PlaybackSessionId } from './ids';
import { marksApi } from './marks';
import { type PlaybackPing, ProgressReceipt } from './schemas';

function wholeMs(ms: number | null | undefined): number | null {
  return typeof ms === 'number' ? Math.round(ms) : null;
}

function placeOf(itemId: ItemId, positionMs: number, durationMs?: number | null) {
  return {
    params: { itemId },
    body: { positionMs: Math.round(positionMs), durationMs: wholeMs(durationMs) },
  };
}

/** Playback progress, resume rails and live-session heartbeats. */
export default function playbackApi(ctx: RequestContext) {
  return {
    progress: () => ctx.get('/progress', ProgressEntry.array()),

    itemProgress: (itemId: ItemId) =>
      ctx.get('/progress/:itemId', ProgressEntry.nullable(), { params: { itemId } }),

    /** Answers whether the title now counts as watched. */
    save: (...place: Parameters<typeof placeOf>) =>
      ctx.put('/progress/:itemId', ProgressReceipt, placeOf(...place)),

    /** `save`, from a page that is closing: the request outlives it. */
    saveOnLeaving: (...place: Parameters<typeof placeOf>) =>
      ctx.put('/progress/:itemId', ProgressReceipt, { ...placeOf(...place), keepalive: true }),

    forget: (itemId: ItemId) => ctx.delete('/progress/:itemId', { params: { itemId } }),

    continueWatching: () => ctx.get('/continue', ContinueItem.array()),

    /** The episode in progress, else the next one, else the first. `null` for a show without
     * episodes. */
    upNext: (showId: ShowId) =>
      ctx.get('/shows/:showId/up-next', UpNext.nullable(), { params: { showId } }),

    /** `null` for a film and after the last episode. */
    nextEpisode: (itemId: ItemId) =>
      ctx.get('/items/:itemId/next', MediaItem.nullable(), { params: { itemId } }),

    /** Empty for a film and after the last episode. */
    following: (itemId: ItemId) =>
      ctx.get('/items/:itemId/following', MediaItem.array(), { params: { itemId } }),

    /** Empty until the account has watched something. */
    forYou: () => ctx.get('/for-you', MediaItem.array()),

    ...marksApi(ctx),

    ping: (ping: PlaybackPing) => ctx.post('/playback/ping', { body: ping }),

    /** Written to the history at once. */
    stop: (sessionId: PlaybackSessionId) => ctx.post('/playback/stop', { body: { sessionId } }),
  };
}

declare module '../../core/client' {
  interface Domains {
    playback: ReturnType<typeof playbackApi>;
  }
}
