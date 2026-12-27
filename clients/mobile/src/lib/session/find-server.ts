import type { KromaClient } from '@kromatv/client';
import { normalizeServerUrl } from '@kromatv/client/accounts';

const PROBE_TIMEOUT_MS = 5000;
const SCHEME = /^https?:\/\//i;

type HealthClient = (url: string) => Pick<KromaClient, 'media'>;

interface FoundServer {
  url: string;
  name?: string;
}

async function probe(address: string, requestClient: HealthClient): Promise<FoundServer> {
  const url = normalizeServerUrl(address);
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), PROBE_TIMEOUT_MS);
  try {
    const health = await requestClient(url).media.health({ signal: abort.signal });
    return { url, name: health.name };
  } finally {
    clearTimeout(timer);
  }
}

/** The KROMA server behind what a person typed. A bare host
 * ("kroma.example.com") tries https first, then http, so nobody has to type
 * the scheme, and each probe checks that a KROMA server really answers there.
 * Rejects with the last probe's error when none does. A server gives its
 * `name` on its own network only. */
export function findServer(typed: string, requestClient: HealthClient): Promise<FoundServer> {
  const address = typed.trim();
  if (SCHEME.test(address)) {
    return probe(address, requestClient);
  }
  return probe(`https://${address}`, requestClient).catch(() =>
    probe(`http://${address}`, requestClient),
  );
}
