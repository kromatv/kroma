import { z } from 'zod';

const API = 'https://api.cloudflare.com/client/v4';
const TIMEOUT_MS = 15_000;
const TTL_SECS = 300;

const Listed = z.object({
  result: z.array(z.object({ id: z.string(), content: z.string().optional() })),
});

/** Who may get a certificate for a host, and the addresses it is reached at. */
export interface Entry {
  host: string;
  account: string;
  ips: readonly string[];
}

export interface Zone {
  /** Has the zone say this of `entry.host` and nothing else. */
  show: (entry: Entry) => Promise<void>;
  /** Has the zone say nothing of `host`. */
  hide: (host: string) => Promise<void>;
  /** Has the zone lead `host` to `ips` alone, and writes nothing when it already does. Nobody may
   *  have a certificate signed for it. */
  lead: (host: string, ips: readonly string[]) => Promise<void>;
}

/** Where `host` is. The addresses are the relays' own and never go through Cloudflare, which
 *  would then hold the traffic. */
function addressesOf({ host, ips }: Pick<Entry, 'host' | 'ips'>) {
  return ips.map((ip) => ({
    type: ip.includes(':') ? 'AAAA' : 'A',
    name: host,
    content: ip,
    ttl: TTL_SECS,
    proxied: false,
  }));
}

/** The records of one server. The CAA record leaves one authority, one of its accounts and one
 *  way to prove the name, so a relay cannot have a certificate signed. */
function recordsOf(entry: Entry) {
  const authority = `letsencrypt.org; accounturi=${entry.account}; validationmethods=tls-alpn-01`;
  const caa = { flags: 0, tag: 'issue', value: authority };
  return [...addressesOf(entry), { type: 'CAA', name: entry.host, data: caa, ttl: TTL_SECS }];
}

const areSame = (shown: readonly (string | undefined)[], wanted: readonly string[]): boolean =>
  shown.length === wanted.length && wanted.every((each) => shown.includes(each));

function callerWith(token: string, zoneId: string) {
  return async (path: string, body?: unknown): Promise<unknown> => {
    const response = await fetch(`${API}/zones/${zoneId}/dns_records${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: body ? JSON.stringify(body) : null,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error(`cloudflare answered ${response.status} for a server's name`);
    }
    return response.json();
  };
}

/** The zone the servers' names are in, through Cloudflare's API. `token` may edit its DNS and
 *  nothing else. */
export function zoneWith(token: string, zoneId: string): Zone {
  const call = callerWith(token, zoneId);
  const held = async (host: string) =>
    Listed.parse(await call(`?${new URLSearchParams({ 'name.exact': host })}`)).result;
  const replace = async (host: string, posts: readonly unknown[]) => {
    const result = await held(host);
    if (result.length + posts.length > 0) {
      await call('/batch', { deletes: result.map(({ id }) => ({ id })), posts });
    }
  };
  return {
    show: (entry) => replace(entry.host, recordsOf(entry)),
    hide: (host) => replace(host, []),
    async lead(host, ips) {
      const shown = (await held(host)).map(({ content }) => content);
      if (!areSame(shown, ips)) {
        await replace(host, addressesOf({ host, ips }));
      }
    },
  };
}
