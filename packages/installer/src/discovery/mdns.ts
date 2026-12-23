import { DNS_TYPE, parseResponse } from './dns';
import { localSubnets } from './lan';
import { DOMAIN, MdnsInstances, type MdnsService } from './mdns-instances';
import { MdnsSockets, type MulticastGroup } from './mdns-sockets';
import { pause } from './pause';

const MDNS_GROUP: MulticastGroup = { address: '224.0.0.251', port: 5353 };
const ASK_AGAIN_MS = 1000;

export interface BrowseOptions {
  durationMs: number;
  signal?: AbortSignal;
  hosts?: readonly string[];
  onService?: (service: MdnsService) => void;
}

/**
 * Asks the network who offers the service types given, such as `_adb._tcp`,
 * and answers every instance that named its port before the window closed.
 * The `hosts` given are asked directly too, which reaches a device the
 * network's multicast does not. A silent network is no error.
 */
export async function mdnsBrowse(
  types: readonly string[],
  options: BrowseOptions,
): Promise<MdnsService[]> {
  if (types.length === 0 || options.signal?.aborted) {
    return [];
  }
  const sockets = await MdnsSockets.open(MDNS_GROUP, localSubnets());
  const instances = new MdnsInstances(types, options.onService);
  sockets.onMessage((message, from) => {
    const portless = instances.hear(parseResponse(message), from.address);
    if (portless.length > 0) {
      sockets.ask(
        portless.map((name) => ({ name, type: DNS_TYPE.srv })),
        [from.address],
      );
    }
  });

  const browse = types.map((type) => ({ name: `${type}.${DOMAIN}`, type: DNS_TYPE.ptr }));
  const ask = () => sockets.ask(browse, options.hosts);
  ask();
  const again = setInterval(ask, ASK_AGAIN_MS);

  await pause(options.durationMs, options.signal);
  clearInterval(again);
  sockets.close();
  return instances.services();
}

/**
 * The port one address offers a service on, as soon as it says so, or null
 * when the wait runs out.
 */
export async function mdnsPort(
  host: string,
  type: string,
  timeoutMs: number,
  signal?: AbortSignal,
): Promise<number | null> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  signal?.addEventListener('abort', stop, { once: true });
  let port: number | null = null;
  await mdnsBrowse([type], {
    durationMs: timeoutMs,
    signal: controller.signal,
    hosts: [host],
    onService: (service) => {
      if (service.host !== host) {
        return;
      }
      port = service.port;
      stop();
    },
  });
  signal?.removeEventListener('abort', stop);
  return port;
}
