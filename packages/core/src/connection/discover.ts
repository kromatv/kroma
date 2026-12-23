// LAN auto-discovery for the KROMA server. Browsers and TV webviews cannot
// browse mDNS from JavaScript, hence the named candidates and the /24 sweep.

import {
  type HealthProbe,
  type LiveServer,
  probeAll,
  type ProbeOptions,
  raceForServer,
  stripTrailingSlash,
} from './health-probe';
import { getLocalIPv4 } from '../device/local-ip';
import { resolveServerOrigin } from './server-origin';

export { getLocalIPv4 } from '../device/local-ip';
export { type ResolvedOrigin, resolveServerOrigin } from './server-origin';

export interface DiscoverOptions {
  candidates?: string[];
  timeoutMs?: number;
  scanSubnet?: boolean;
  port?: number;
  concurrency?: number;
  localIp?: string;
  fetch?: typeof globalThis.fetch;
  browse?: (timeoutMs: number) => Promise<Array<{ host: string; port: number; name?: string }>>;
  browseMs?: number;
}

export const DEFAULT_DISCOVERY_CANDIDATES = ['http://kroma.local:4040'];

const fetchOf = (opts: DiscoverOptions) => opts.fetch ?? globalThis.fetch?.bind(globalThis);

const namedOrigins = (opts: DiscoverOptions) =>
  (opts.candidates ?? DEFAULT_DISCOVERY_CANDIDATES).map(stripTrailingSlash);

type Fetch = ProbeOptions['fetch'];

const knownHosts = ({ timeoutMs = 2000 }: DiscoverOptions, fetch: Fetch): ProbeOptions => ({
  fetch,
  timeoutMs,
});

const subnetSweep = (opts: DiscoverOptions, fetch: Fetch): ProbeOptions => ({
  ...knownHosts({ timeoutMs: opts.timeoutMs ?? 1500 }, fetch),
  concurrency: opts.concurrency ?? 48,
});

async function subnetOrigins(opts: DiscoverOptions): Promise<string[]> {
  if (opts.scanSubnet === false) {
    return [];
  }
  const ip = opts.localIp ?? (await getLocalIPv4());
  return ip ? subnetCandidates(ip, opts.port) : [];
}

export async function discoverServer(opts: DiscoverOptions = {}): Promise<string | null> {
  const fetchFn = fetchOf(opts);
  if (!fetchFn) {
    return null;
  }
  // Browse and named candidates run concurrently: wifi that blocks multicast
  // makes the browse cost its full timeout, so the worst case is the slower of
  // the two rather than their sum. A browse hit still wins when it answers.
  const [announced, named] = await Promise.all([
    browsedOrigins(opts, fetchFn),
    raceForServer(namedOrigins(opts), knownHosts(opts, fetchFn)),
  ]);
  return (
    announced[0] || named || raceForServer(await subnetOrigins(opts), subnetSweep(opts, fetchFn))
  );
}

// A browse that throws is a browse that found nothing: it sits in front of two
// working fallbacks and must never be the reason discovery fails.
async function browsedOrigins(
  opts: DiscoverOptions,
  fetchFn: typeof globalThis.fetch,
): Promise<string[]> {
  if (!opts.browse) {
    return [];
  }
  let announced: Array<{ host: string; port: number }> = [];
  try {
    announced = await opts.browse(opts.browseMs ?? 1500);
  } catch {
    return [];
  }
  const resolved = await Promise.all(
    announced.map((service) =>
      resolveServerOrigin(`${service.host}:${service.port}`, {
        fetch: fetchFn,
        timeoutMs: opts.timeoutMs ?? 2000,
      }),
    ),
  );
  return resolved.filter((hit) => hit !== null).map((hit) => hit.url);
}

export interface DiscoveredServer {
  url: string;
  name?: string;
  version?: string;
  instanceId?: string;
}

// The fingerprint fallback (servers too old to send an `instanceId`) is a guess,
// so it is namespaced and cannot collide with a real id.
function identityOf(body: HealthProbe): string {
  if (body.instanceId) {
    return `id:${body.instanceId}`;
  }
  return `fp:${[body.name, body.version, body.libraries, body.items, body.shows].join('|')}`;
}

/** Every live KROMA server on the network. Duplicate answers for one server
 *  (its mDNS name and its IP) collapse on identity, keeping the first origin. */
export async function discoverServers(opts: DiscoverOptions = {}): Promise<DiscoveredServer[]> {
  const fetchFn = fetchOf(opts);
  if (!fetchFn) {
    return [];
  }
  const known = knownHosts(opts, fetchFn);
  const [announced, named, swept] = await Promise.all([
    browsedOrigins(opts, fetchFn).then((origins) => probeAll(origins, known)),
    probeAll(namedOrigins(opts), known),
    subnetOrigins(opts).then((origins) => probeAll(origins, subnetSweep(opts, fetchFn))),
  ]);
  // Announced servers come first: a published origin is the only one that can
  // carry a non-default port or a TLS front door. Named candidates stay ahead of
  // the sweep so a `.local` origin wins over the bare IP for the same server.
  return distinctServers([...announced, ...named, ...swept]);
}

function distinctServers(answers: LiveServer[]): DiscoveredServer[] {
  const found = new Map<string, DiscoveredServer>();
  for (const { url, body } of answers) {
    const key = identityOf(body);
    if (!found.has(key)) {
      const { name, version, instanceId } = body;
      found.set(key, { url, name, version, instanceId });
    }
  }
  return [...found.values()];
}

/** Every `http://<prefix>.1..254:<port>` origin in the /24 containing `ip`,
 *  excluding the device's own address. */
export function subnetCandidates(ip: string, port = 4040): string[] {
  const m = /^(\d{1,3}\.\d{1,3}\.\d{1,3})\.(\d{1,3})$/.exec(ip);
  if (!m) {
    return [];
  }
  const prefix = m[1];
  const self = Number(m[2]);
  const hosts: string[] = [];
  for (let host = 1; host <= 254; host += 1) {
    if (host !== self) {
      hosts.push(`http://${prefix}.${host}:${port}`);
    }
  }
  return hosts;
}
