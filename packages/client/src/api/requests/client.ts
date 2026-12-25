import { z } from 'zod';
import type { RequestContext } from '../../core/client';
import { JobStarted } from '../jobs';
import {
  type GrabBody,
  InteractiveSearchView,
  RequestLedgerView,
  type SearchScope,
  SeasonLedgerView,
  WantedEntry,
} from './acquisition';
import type { RequestId } from './ids';
import {
  CalendarEntry,
  type CreateRequestBody,
  MediaRequest,
  type RequestCoverage,
  RequestsView,
} from './schemas';

const AutoSearchResult = z.object({ grabbed: z.boolean(), title: z.string().optional() });

const WHOLE_REQUEST: SearchScope = { scope: 'all' };

/** Media requests: submit (an Overseerr-style ask for a title), track your own,
 * and moderate the queue with `requests.manage`. */
export default function requestsApi(ctx: RequestContext) {
  return {
    /** Everyone's for a `requests.manage` holder, unless `mine` is true. */
    list: (opts?: { mine?: boolean }) =>
      ctx.get('/requests', RequestsView, { query: { mine: opts?.mine } }),

    /** Not out yet, the nearest first. `mine: true` keeps the caller's own. */
    calendar: (opts?: { mine?: boolean }) =>
      ctx.get('/requests/calendar', CalendarEntry.array(), { query: { mine: opts?.mine } }),

    /** Out and not on disk yet. `mine: true` keeps the caller's own. */
    missing: (opts?: { mine?: boolean }) =>
      ctx.get('/requests/missing', CalendarEntry.array(), { query: { mine: opts?.mine } }),

    /** Grabs the best release of every open item that is out. Requires `requests.manage`. */
    searchAllMissing: () => ctx.post('/requests/search-missing', JobStarted),

    /** Slow: a live sweep of the indexers. Requires `requests.manage`. */
    autoSearch: (id: RequestId) =>
      ctx.post('/requests/:id/auto-search', AutoSearchResult, { params: { id } }),

    /** A second one for the same title joins the open one, and can add seasons. */
    create: (body: CreateRequestBody) => ctx.post('/requests', MediaRequest, { body }),

    /** An own pending request, or any for a manager. */
    delete: (id: RequestId) => ctx.delete('/requests/:id', { params: { id } }),

    /** Makes the wanted list and starts the search. Requires `requests.manage`. */
    approve: (id: RequestId) => ctx.post('/requests/:id/approve', MediaRequest, { params: { id } }),

    deny: (id: RequestId, note?: string) =>
      ctx.post('/requests/:id/deny', MediaRequest, { params: { id }, body: note ? { note } : {} }),

    /** Every season and episode it covers, with its state. Requires `requests.manage`. */
    wanted: (id: RequestId) =>
      ctx.get('/requests/:id/wanted', WantedEntry.array(), { params: { id } }),

    /** Both null is the whole show. An episode that stays keeps its state. Requires
     * `requests.manage`. */
    setCoverage: (id: RequestId, body: RequestCoverage) =>
      ctx.put('/requests/:id/coverage', MediaRequest, { params: { id }, body }),

    /** Every season as TMDB has it, with what the request covers and the library holds: `wanted`
     * knows only the request's own rows. Requires `requests.manage`. */
    ledger: (id: RequestId) =>
      ctx.get('/requests/:id/ledger', RequestLedgerView, { params: { id } }),

    /** One TMDB call per season opened. Requires `requests.manage`. */
    seasonLedger: (id: RequestId, season: number) =>
      ctx.get('/requests/:id/ledger/:season', SeasonLedgerView, { params: { id, season } }),

    /** Slow: a live sweep of the indexers, narrowed to `scope`. Refused releases come with their
     * reasons. Requires `requests.manage`. */
    searchReleases: (id: RequestId, scope: SearchScope = WHOLE_REQUEST) =>
      ctx.get('/requests/:id/search', InteractiveSearchView, {
        params: { id },
        query: { ...scope },
      }),

    grab: (id: RequestId, body: GrabBody) =>
      ctx.post('/requests/:id/grab', { params: { id }, body }),
  };
}

declare module '../../core/client' {
  interface Domains {
    requests: ReturnType<typeof requestsApi>;
  }
}
