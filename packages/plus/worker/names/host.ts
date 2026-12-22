import { fromB64url } from '@kromatv/relay-grant';

const BASE32 = 'abcdefghijklmnopqrstuvwxyz234567';
const LENGTH = 20;
const HASHED_BYTES = 13;
const SPARE_BITS = 4n;

/** The host that stands for a server's public key: the start of the key's hash, in `zone`.
 *  `kroma-tunnel` makes the same one, so nobody chooses a name and none is ever asked twice. */
export async function hostOf(publicKey: string, zone: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', fromB64url(publicKey));
  const start = Array.from(new Uint8Array(digest, 0, HASHED_BYTES), (byte) =>
    byte.toString(16).padStart(2, '0'),
  );
  const digits = (BigInt(`0x${start.join('')}`) >> SPARE_BITS).toString(32).padStart(LENGTH, '0');
  const name = Array.from(digits, (digit) => BASE32.charAt(Number.parseInt(digit, 32)));
  return `${name.join('')}.${zone}`;
}
