import type { Why } from '../src/feed';

const HANDSHAKE_REFUSED = 525;
const NO_WAY_THERE = new Set([521, 522, 523]);

/**
 * Asks a relay by `fetch`, which leaves Cloudflare from other addresses than a socket does. A relay
 * refuses a visit to its own name, and Cloudflare answers 525 when a TLS handshake is refused.
 */
export async function askRelayByFetch(host: string, signal: AbortSignal): Promise<Why | null> {
  try {
    const { status, body } = await fetch(`https://${host}/`, { keepalive: false, signal });
    await body?.cancel();
    if (status === HANDSHAKE_REFUSED) {
      return null;
    }
    return NO_WAY_THERE.has(status) ? 'unreached' : 'wrong';
  } catch {
    return 'unreached';
  }
}
