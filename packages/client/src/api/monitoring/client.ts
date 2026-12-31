import { z } from 'zod';
import type { RequestContext } from '../../core/client';
import {
  type EpisodeRef,
  type RequestKind,
  RequestLedgerView,
  SeasonLedgerView,
} from '../requests';
import {
  BulkMonitorResult,
  type EpisodeMonitoringBody,
  LibraryTitle,
  type MonitorBody,
  MonitoredSummary,
  MonitoredTitle,
  MonitorResult,
  SearchNow,
  type TitleRef,
} from './schemas';

const Removed = z.object({ ok: z.boolean() });

const title = (kind: RequestKind, tmdbId: number) => ({ params: { kind, tmdbId } });

function ledgerApi(ctx: RequestContext) {
  return {
    /** The title as TMDB knows it, against its rows and the library. */
    ledger: (kind: RequestKind, tmdbId: number) =>
      ctx.get('/monitoring/:kind/:tmdbId/ledger', RequestLedgerView, title(kind, tmdbId)),

    seasonLedger: (tmdbId: number, season: number) =>
      ctx.get('/monitoring/:kind/:tmdbId/ledger/:season', SeasonLedgerView, {
        params: { kind: 'show', tmdbId, season },
      }),
  };
}

/** Monitoring (`library.manage`): the titles the server wants to hold, Sonarr
 * and Radarr's model. A monitored movie is searched once available; a
 * monitored show is searched episode by episode. */
export default function monitoringApi(ctx: RequestContext) {
  return {
    list: () => ctx.get('/monitoring', MonitoredSummary.array()),

    library: () => ctx.get('/monitoring/library', LibraryTitle.array()),

    /** Rejects with a 404 when it is not monitored. */
    get: (kind: RequestKind, tmdbId: number) =>
      ctx.get('/monitoring/:kind/:tmdbId', MonitoredTitle, title(kind, tmdbId)),

    /** Whether a title is monitored, for one that may well not be. */
    followed: (kind: RequestKind, tmdbId: number) =>
      ctx.get('/monitoring/:kind/:tmdbId/followed', z.boolean(), title(kind, tmdbId)),

    /** A preset chooses a show's episodes again. With `searchNow` the answer says whether the
     * search started. */
    monitor: (kind: RequestKind, tmdbId: number, body: MonitorBody = {}) =>
      ctx.put('/monitoring/:kind/:tmdbId', MonitorResult, { ...title(kind, tmdbId), body }),

    unmonitor: (kind: RequestKind, tmdbId: number) =>
      ctx.delete('/monitoring/:kind/:tmdbId', Removed, title(kind, tmdbId)),

    /** For what is missing, or just for `units`. It asks and downloads nothing in the caller's
     * name. */
    search: (kind: RequestKind, tmdbId: number, units: EpisodeRef[] = []) =>
      ctx.post('/monitoring/:kind/:tmdbId/search', SearchNow, {
        ...title(kind, tmdbId),
        body: { units },
      }),

    setEpisodes: (tmdbId: number, body: EpisodeMonitoringBody) =>
      ctx.put('/monitoring/:kind/:tmdbId/episodes', MonitoredTitle, {
        ...title('show', tmdbId),
        body,
      }),

    /** At most 500 titles. */
    bulk: (titles: TitleRef[], body: MonitorBody = {}) =>
      ctx.post('/monitoring/bulk', BulkMonitorResult, { body: { titles, ...body } }),

    ...ledgerApi(ctx),
  };
}

declare module '../../core/client' {
  interface Domains {
    monitoring: ReturnType<typeof monitoringApi>;
  }
}
