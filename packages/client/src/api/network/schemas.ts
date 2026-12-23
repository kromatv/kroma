import { z } from 'zod';

/** Where one outbound connection went: straight out, through the VPN tunnel, or
 * nowhere because a rule refused it. */
export const FlowRoute = z.enum(['direct', 'vpn', 'blocked']);
export type FlowRoute = z.infer<typeof FlowRoute>;

/** The firewall's answer to a connection, independent of the road it took. */
export const FlowVerdict = z.enum(['allowed', 'blocked']);
export type FlowVerdict = z.infer<typeof FlowVerdict>;

/** One outbound connection the server or a module opened. `id` is the
 * journal's counter, `caller` is `core` or a module id, `at` is epoch
 * milliseconds, `rule` is the id of the rule that matched (null when the
 * default action decided). */
export const Flow = z.object({
  id: z.number().int().nonnegative(),
  at: z.number(),
  caller: z.string(),
  purpose: z.string(),
  method: z.string(),
  host: z.string(),
  port: z.number().int(),
  route: FlowRoute,
  status: z.number().int().nullable(),
  bytesIn: z.number().nonnegative(),
  bytesOut: z.number().nonnegative(),
  durationMs: z.number().nonnegative(),
  error: z.string().nullable(),
  rule: z.string().nullable(),
});
export type Flow = z.infer<typeof Flow>;

/** `GET /api/admin/network/flows`, newest first: one page, and how many
 * connections match across every page. */
export const FlowsView = z.object({
  flows: z.array(Flow),
  total: z.number().int().nonnegative(),
});
export type FlowsView = z.infer<typeof FlowsView>;

/** The journal's server-side filters; an absent one matches everything. `before`
 * keeps out every connection from that id on, so pages taken from it stay put
 * while new ones arrive. `host` is a case-blind search in `host:port`. */
/** The `rule` a flow carries when the network refused it because its module
 * never declared that destination in its `permissions`. */
export const UNDECLARED_RULE = 'permission:net.connect';

export type FlowQuery = {
  limit?: number;
  offset?: number;
  before?: number;
  caller?: string;
  purpose?: string;
  verdict?: FlowVerdict;
  host?: string;
};

/** One (caller, purpose, host, route) group of connections over the window. */
export const SummaryRow = z.object({
  caller: z.string(),
  purpose: z.string(),
  host: z.string(),
  route: FlowRoute,
  verdict: FlowVerdict,
  count: z.number().int().nonnegative(),
  bytesIn: z.number().nonnegative(),
  bytesOut: z.number().nonnegative(),
  lastAt: z.number(),
});
export type SummaryRow = z.infer<typeof SummaryRow>;

export const SummaryTotals = z.object({
  flows: z.number().int().nonnegative(),
  blocked: z.number().int().nonnegative(),
  bytesIn: z.number().nonnegative(),
  bytesOut: z.number().nonnegative(),
});
export type SummaryTotals = z.infer<typeof SummaryTotals>;

/** `GET /api/admin/network/summary`: every connection since `since` (epoch
 * milliseconds), totalled and grouped. */
export const NetworkSummary = z.object({
  since: z.number(),
  totals: SummaryTotals,
  rows: z.array(SummaryRow),
});
export type NetworkSummary = z.infer<typeof NetworkSummary>;

/** The road a client took to reach the server. */
export const InboundVia = z.enum(['lan', 'vpn', 'tunnel', 'internet']);
export type InboundVia = z.infer<typeof InboundVia>;

/** One (address, road, User-Agent) group of requests over the window. */
export const InboundRow = z.object({
  address: z.string(),
  via: InboundVia,
  userAgent: z.string(),
  count: z.number().int().nonnegative(),
  bytesIn: z.number().nonnegative(),
  bytesOut: z.number().nonnegative(),
  lastAt: z.number(),
});
export type InboundRow = z.infer<typeof InboundRow>;

export const InboundTotals = z.object({
  requests: z.number().int().nonnegative(),
  addresses: z.number().int().nonnegative(),
  bytesIn: z.number().nonnegative(),
  bytesOut: z.number().nonnegative(),
});
export type InboundTotals = z.infer<typeof InboundTotals>;

/** `GET /api/admin/network/inbound`: every client request since `since` (epoch
 * milliseconds), totalled and grouped, the most recently seen first. */
export const InboundSummary = z.object({
  since: z.number(),
  totals: InboundTotals,
  rows: z.array(InboundRow),
});
export type InboundSummary = z.infer<typeof InboundSummary>;

/** What a matching rule does with a connection: `direct`, `block`, or the name of
 * the network it goes through. */
export const RuleAction = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
export type RuleAction = z.infer<typeof RuleAction>;

/** One way out a module offers. Its endpoint and credentials stay in the core. */
export const NetworkView = z.object({
  name: z.string(),
  label: z.string(),
  carries: z.object({ tcp: z.boolean(), udp: z.boolean(), dns: z.boolean() }),
  up: z.boolean(),
  exit: z.string().nullish(),
});
export type NetworkView = z.infer<typeof NetworkView>;

/** `GET /api/admin/network/networks`. */
export const NetworksView = z.object({ networks: z.array(NetworkView) });
export type NetworksView = z.infer<typeof NetworksView>;

/** What happens to a connection no rule matches. */
export const DefaultAction = z.enum(['allow', 'block']);
export type DefaultAction = z.infer<typeof DefaultAction>;

/** One firewall rule. A null matcher matches anything; `host` is an exact name
 * or `*.suffix`. Rules are read in order and the first match wins. */
export const Rule = z.object({
  id: z.string(),
  caller: z.string().nullable(),
  purpose: z.string().nullable(),
  host: z.string().nullable(),
  port: z.number().int().min(1).max(65535).nullish(),
  address: z.string().nullish(),
  action: RuleAction,
  note: z.string().nullable(),
});
export type Rule = z.infer<typeof Rule>;

/** A purpose some caller declared, offered when writing a rule. */
export const DeclaredPurpose = z.object({ caller: z.string(), purpose: z.string() });
export type DeclaredPurpose = z.infer<typeof DeclaredPurpose>;

/** `GET /api/admin/network/rules`. */
export const RulesView = z.object({
  defaultAction: DefaultAction,
  rules: z.array(Rule),
  purposes: z.array(DeclaredPurpose),
});
export type RulesView = z.infer<typeof RulesView>;

/** `PUT /api/admin/network/rules` body: the whole list, replacing the stored one. */
export const RulesUpdate = RulesView.pick({ defaultAction: true, rules: true });
export type RulesUpdate = z.infer<typeof RulesUpdate>;

/** Whether a socket answers the whole network or only this machine. */
export const ListenerExposure = z.enum(['network', 'loopback']);
export type ListenerExposure = z.infer<typeof ListenerExposure>;

/** One socket the server or a module is listening on. A Unix socket's
 *  `address` is its path, and it has no `port`. */
export const Listener = z.object({
  owner: z.string(),
  protocol: z.enum(['tcp', 'udp', 'unix']),
  address: z.string(),
  port: z.number().int().optional(),
  purpose: z.string(),
  exposure: ListenerExposure,
});
export type Listener = z.infer<typeof Listener>;

/** `GET /api/admin/network/listeners`. */
export const ListenersView = z.object({ listeners: z.array(Listener) });
export type ListenersView = z.infer<typeof ListenersView>;

/** A middleware that did not answer in time, and whether that blocked the
 * connection it was asked about. `at` is epoch milliseconds. */
export const MiddlewareSkip = z.object({
  at: z.number(),
  module: z.string(),
  caller: z.string(),
  purpose: z.string(),
  host: z.string(),
  port: z.number(),
  blocked: z.boolean(),
});
export type MiddlewareSkip = z.infer<typeof MiddlewareSkip>;

/** One module that sees a network decision before it is applied. A `required`
 * one blocks the connection when it does not answer in time. `skipped` counts
 * the times it did not, since the server started. */
export const Middleware = z.object({
  module: z.string(),
  required: z.boolean(),
  answering: z.boolean(),
  skipped: z.number(),
  lastSkip: MiddlewareSkip.nullish(),
});
export type Middleware = z.infer<typeof Middleware>;

/** `GET /api/admin/network/middleware`, in the order each is asked. */
export const MiddlewareView = z.object({ middleware: z.array(Middleware) });
export type MiddlewareView = z.infer<typeof MiddlewareView>;

/** `PUT /api/admin/network/middleware`: the whole order. */
export interface MiddlewareOrder {
  middleware: { module: string; required: boolean }[];
}

/** `GET /api/admin/network/public-route`: whether signed-in apps are offered
 * the server's own public address. `asking` is a certificate on its way,
 * `refused` one the authority would not sign, asked for again at `retryMs`;
 * `untilMs` is when the one in use expires. Times are epoch milliseconds. */
export const PublicRoute = z.discriminatedUnion('state', [
  z.object({ state: z.literal('closed') }),
  z.object({ state: z.literal('asking') }),
  z.object({ state: z.literal('refused'), why: z.string(), retryMs: z.number() }),
  z.object({ state: z.literal('open'), ip: z.string(), untilMs: z.number() }),
]);
export type PublicRoute = z.infer<typeof PublicRoute>;

const address = z.string();

const RelayStanding = z.discriminatedUnion('state', [
  z.object({ state: z.literal('off') }),
  z.object({ state: z.literal('connecting'), address }),
  z.object({
    state: z.literal('refused'),
    address,
    why: z.enum(['pass', 'key', 'blocked', 'full']),
  }),
  z.object({ state: z.literal('unreachable'), address, why: z.string() }),
  z.object({ state: z.literal('unsigned'), address, why: z.string().nullable() }),
  z.object({ state: z.literal('connected'), address }),
]);

/** `GET /api/admin/network/relay`: whether a KROMA+ relay leads visitors to the
 * server at `address`. `refused` is the relay's own no, by its code; `unsigned`
 * is connected with no certificate for the address yet, and `why` is null until
 * a first try failed. A server with `takesNames` goes by a name its owner chose. `domain` is
 * the one its owner attached, null for none, and is missing from a server that takes none:
 * it is reached there too once `signed`. */
export const RelayRoute = RelayStanding.and(
  z.object({
    takesNames: z.boolean().optional(),
    domain: z.object({ address, signed: z.boolean(), why: z.string().nullable() }).nullish(),
  }),
);
export type RelayRoute = z.infer<typeof RelayRoute>;
