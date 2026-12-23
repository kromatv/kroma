import { b64url } from '@kromatv/relay-grant';
import { sign } from './identity';

const VERSION = 'v1';

/** How long a relay lets a server in on one pass. */
export const PASS_TTL_SECS = 24 * 60 * 60;

export interface Admission {
  licence: string;
  server: string;
  bps: number | null;
  /** The host that was chosen for the server, if one was. */
  host?: string | undefined;
  now: number;
}

/** Signs the pass `server` shows a relay. */
export async function mintPass(key: CryptoKey, admission: Admission): Promise<string> {
  const { licence, server, bps, host, now } = admission;
  const payload = JSON.stringify({
    lic: licence,
    srv: server,
    iat: now,
    exp: now + PASS_TTL_SECS,
    bps,
    hosts: host && [host],
  });
  const signature = await sign(key, 'pass', payload);
  return `${VERSION}.${b64url(new TextEncoder().encode(payload))}.${signature}`;
}
