import type { RequestContext } from '../../core/client';
import {
  type FlowQuery,
  FlowsView,
  InboundSummary,
  ListenersView,
  type MiddlewareOrder,
  MiddlewareView,
  NetworksView,
  NetworkSummary,
  PublicRoute,
  RelayRoute,
  RulesView,
  type RulesUpdate,
} from './schemas';

/** The outbound firewall and its journal, for holders of `settings.manage`:
 * every connection the server and its modules open, the rules that route
 * them, the sockets listening for the network, and the clients that reach them. */
export default function networkApi(ctx: RequestContext) {
  return {
    flows: (query: FlowQuery = {}) => ctx.get('/admin/network/flows', FlowsView, { query }),

    /** Totals and per-destination groups over the last `days`, only `caller`'s
     * connections when one is named. */
    summary: (days = 7, caller?: string) =>
      ctx.get('/admin/network/summary', NetworkSummary, {
        query: caller ? { days, caller } : { days },
      }),

    /** The clients that reached the server over the last `days`. */
    inbound: (days = 7) => ctx.get('/admin/network/inbound', InboundSummary, { query: { days } }),

    rules: () => ctx.get('/admin/network/rules', RulesView),

    /** Replaces the whole list. A refusal is a 400 whose `code` names what is
     * wrong with it. */
    saveRules: (update: RulesUpdate) => ctx.put('/admin/network/rules', { body: update }),

    listeners: () => ctx.get('/admin/network/listeners', ListenersView),

    /** Whether signed-in apps are offered the server's own public address. */
    publicRoute: () => ctx.get('/admin/network/public-route', PublicRoute),

    /** Whether a KROMA+ relay leads visitors to the server, and at which address. */
    relay: () => ctx.get('/admin/network/relay', RelayRoute),

    networks: () => ctx.get('/admin/network/networks', NetworksView),

    /** The modules a decision is put to before it is applied, in order. */
    middleware: () => ctx.get('/admin/network/middleware', MiddlewareView),

    /** Replaces the order, and which middlewares are required. */
    saveMiddleware: (order: MiddlewareOrder) =>
      ctx.put('/admin/network/middleware', { body: order }),
  };
}

declare module '../../core/client' {
  interface Domains {
    network: ReturnType<typeof networkApi>;
  }
}
