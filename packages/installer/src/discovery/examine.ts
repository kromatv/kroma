import { identify } from '../platforms/identify';
import { detailPorts, sweepPorts } from '../platforms/registry';
import type { Television } from '../shared/television';
import type { MdnsService } from './mdns-instances';
import { mapPool } from './pool';
import type { SsdpReply } from './ssdp';
import { tcpOpen } from './tcp';
import { fetchDeviceDescription, type UpnpDevice } from './upnp';

const CONNECT_TIMEOUT_MS = 500;
const DESCRIPTION_CONCURRENCY = 8;

/** What a host told the whole network about itself, before anything asked it. */
export interface Said {
  upnp?: UpnpDevice;
  advertised?: readonly MdnsService[];
}

/** The set at `host`, or null for a silent host, one no platform knows, or once `signal` aborts. */
export async function examine(
  host: string,
  said: Said,
  signal?: AbortSignal,
): Promise<Television | null> {
  const ports = await openOf(host, sweepPorts());
  const silent = ports.size === 0 && !said.upnp && !said.advertised;
  if (silent || signal?.aborted) {
    return null;
  }

  for (const port of await openOf(host, detailPorts())) {
    ports.add(port);
  }
  return identify(host, ports, said.upnp, said.advertised);
}

/** The description each SSDP reply points at, by host, a host that replied twice asked once. */
export async function describedHosts(
  replies: readonly SsdpReply[],
): Promise<Map<string, UpnpDevice>> {
  const first = new Map<string, SsdpReply>();
  for (const reply of replies) {
    if (!first.has(reply.host)) {
      first.set(reply.host, reply);
    }
  }

  const devices = new Map<string, UpnpDevice>();
  await mapPool([...first.values()], DESCRIPTION_CONCURRENCY, async (reply) => {
    const device = await fetchDeviceDescription(reply.location);
    if (device) {
      devices.set(reply.host, device);
    }
  });
  return devices;
}

async function openOf(host: string, ports: readonly number[]): Promise<Set<number>> {
  const reachable = await Promise.all(
    ports.map(async (port) => ((await tcpOpen(host, port, CONNECT_TIMEOUT_MS)) ? port : null)),
  );
  return new Set(reachable.filter((port): port is number => port !== null));
}
