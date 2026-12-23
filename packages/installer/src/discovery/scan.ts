import { browsedServices, platforms, searchTargets } from '../platforms/registry';
import type { Television } from '../shared/television';
import { arpHosts } from './arp';
import { describedHosts, examine } from './examine';
import { localSubnets, prefixOf, subnetHosts } from './lan';
import { mdnsBrowse } from './mdns';
import type { MdnsService } from './mdns-instances';
import { pause } from './pause';
import { mapPool } from './pool';
import { byHost, Sightings } from './sightings';
import { ssdpSearch } from './ssdp';

const HOST_CONCURRENCY = 64;
const SSDP_WINDOW_MS = 2000;
const MDNS_WINDOW_MS = 3000;
const BETWEEN_ROUNDS_MS = 1500;

export interface ScanOptions {
  hosts?: readonly string[];
  platforms?: readonly string[];
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
  onFound?: (tv: Television) => void;
}

export interface WatchOptions extends ScanOptions {
  onRound?: (round: number) => void;
}

/** One pass over the network. */
export async function scan(options: ScanOptions = {}): Promise<Television[]> {
  const sightings = new Sightings(options.onFound);
  const discovered = discoveredSets(options.platforms);
  const announced = ssdpSearch(SSDP_WINDOW_MS, options.signal, searchTargets());
  const targets = await targetsOf(options.hosts);
  const advertising = mdnsBrowse(browsedServices(), {
    durationMs: MDNS_WINDOW_MS,
    signal: options.signal,
    hosts: targets,
  });

  for (const television of await discovered) {
    if (isAskedFor(television.host, options.hosts)) {
      sightings.add(television);
    }
  }
  await probe(targets, options, sightings);

  // A set that answered a port was identified before its description arrived,
  // so it is asked again once there is a name and a model to give it.
  const described = await describedHosts(await announced);
  const advertised = byAdvertiser(await advertising);
  for (const host of new Set([...described.keys(), ...advertised.keys()])) {
    const said = { upnp: described.get(host), advertised: advertised.get(host) };
    const television = await examine(host, said, options.signal);
    if (television && isAskedFor(television.platform, options.platforms)) {
      sightings.replace(television);
    }
  }
  return sightings.byHost();
}

function targetsOf(hosts: readonly string[] = []): Promise<string[]> {
  return hosts.length > 0 ? Promise.resolve([...hosts]) : sweepTargets();
}

/** Naming nothing in particular asks for everything. */
function isAskedFor(value: string, asked: readonly string[] = []): boolean {
  return asked.length === 0 || asked.includes(value);
}

async function discoveredSets(asked?: readonly string[]): Promise<Television[]> {
  const sets = await Promise.all(
    platforms()
      .filter((module) => isAskedFor(module.id, asked))
      .map((module) => module.discover?.() ?? Promise.resolve([])),
  );
  return sets.flat();
}

async function probe(
  targets: readonly string[],
  options: ScanOptions,
  sightings: Sightings,
): Promise<void> {
  let done = 0;
  const visit = async (host: string) => {
    const television = await examine(host, {}, options.signal);
    options.onProgress?.(++done, targets.length);
    if (television && isAskedFor(television.platform, options.platforms)) {
      sightings.add(television);
    }
  };

  await mapPool(targets, HOST_CONCURRENCY, (host) =>
    options.signal?.aborted ? Promise.resolve() : visit(host),
  );
}

/**
 * Scans again and again until the signal aborts, reporting a set the first time
 * it answers and every time what it says about itself changes.
 */
export async function watch(options: WatchOptions): Promise<Television[]> {
  const seen = new Map<string, Television>();
  const onFound = (tv: Television) => {
    const before = seen.get(tv.host);
    seen.set(tv.host, tv);
    if (!before || saysSomethingNew(before, tv)) {
      options.onFound?.(tv);
    }
  };

  let round = 0;
  while (!options.signal?.aborted) {
    round += 1;
    options.onRound?.(round);
    await scan({ ...options, onFound });
    if (options.signal?.aborted) {
      break;
    }
    await pause(BETWEEN_ROUNDS_MS, options.signal);
  }
  return [...seen.values()].sort(byHost);
}

function saysSomethingNew(before: Television, now: Television): boolean {
  return (
    before.developerMode !== now.developerMode ||
    before.nextStep !== now.nextStep ||
    before.name !== now.name
  );
}

/** The hosts this machine already knows first, then the rest of its own /24s. */
export async function sweepTargets(): Promise<string[]> {
  const subnets = localSubnets();
  const prefixes = new Set(subnets.map((subnet) => subnet.prefix));
  const known = (await arpHosts()).filter((host) => {
    const prefix = prefixOf(host);
    return prefix !== null && prefixes.has(prefix);
  });

  const unknown = subnets.flatMap((subnet) =>
    subnetHosts(subnet.prefix, subnet.address).filter((host) => !known.includes(host)),
  );
  return [...known, ...unknown];
}

function byAdvertiser(services: readonly MdnsService[]): Map<string, MdnsService[]> {
  const grouped = new Map<string, MdnsService[]>();
  for (const service of services) {
    grouped.set(service.host, [...(grouped.get(service.host) ?? []), service]);
  }
  return grouped;
}
