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

    /** Only `caller`'s connections when one is named. */
    summary: (days = 7, caller?: string) =>
      ctx.get('/admin/network/summary', NetworkSummary, {
        query: caller ? { days, caller } : { days },
      }),

    inbound: (days: number) =>
      ctx.get('/admin/network/inbound', InboundSummary, { query: { days } }),

    rules: () => ctx.get('/admin/network/rules', RulesView),

    /** Replaces the whole list. A refusal is a 400 whose `code` says why. */
    saveRules: (update: RulesUpdate) => ctx.put('/admin/network/rules', { body: update }),

    listeners: () => ctx.get('/admin/network/listeners', ListenersView),

    /** Whether signed-in apps are offered the server's own public address. */
    publicRoute: () => ctx.get('/admin/network/public-route', PublicRoute),

    /** Whether a KROMA+ relay leads to the server, and at which address. */
    relay: () => ctx.get('/admin/network/relay', RelayRoute),

    networks: () => ctx.get('/admin/network/networks', NetworksView),

    /** In the order a decision is put to them. */
    middleware: () => ctx.get('/admin/network/middleware', MiddlewareView),

    /** Replaces the order, and which ones are required. */
    saveMiddleware: (order: MiddlewareOrder) =>
      ctx.put('/admin/network/middleware', { body: order }),
  };
}

declare module '../../core/client' {
  interface Domains {
    network: ReturnType<typeof networkApi>;
  }
}
