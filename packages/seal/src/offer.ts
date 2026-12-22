import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { ml_kem768_x25519 as xwing } from '@noble/post-quantum/hybrid.js';
import { b64url, fromB64url } from './base64url';
import type { SealKey } from './envelope';

/** What the two ends agree a key for. A key agreed for one channel opens
 * nothing on another. */
export type SealChannel = 'push';

/** One client's half of the agreement. */
export interface SealOffer {
  /** The X-Wing public key (X25519 and ML-KEM-768), base64url. */
  publicKey: string;
  /** Turns the server's ciphertext into the key both ends now hold. Throws on
   * text that is not an X-Wing ciphertext. */
  accept(ciphertext: string): SealKey;
}

const SALT = 'kroma.seal.v1';
const KEY_BYTES = 32;
const ID_BYTES = 8;

const ascii = (text: string) => new TextEncoder().encode(text);

function keyFrom(secret: Uint8Array, channel: SealChannel): SealKey {
  const okm = hkdf(sha256, secret, ascii(SALT), ascii(channel), KEY_BYTES + ID_BYTES);
  return { id: b64url(okm.slice(KEY_BYTES)), key: b64url(okm.slice(0, KEY_BYTES)) };
}

/** Opens an agreement from 32 random bytes, which the caller supplies because
 * React Native has no random source of its own. They are the private key: use
 * them once and keep them nowhere. */
export function offerSeal(seed: Uint8Array, channel: SealChannel): SealOffer {
  const { publicKey, secretKey } = xwing.keygen(seed);
  return {
    publicKey: b64url(publicKey),
    accept: (ciphertext) => keyFrom(xwing.decapsulate(fromB64url(ciphertext), secretKey), channel),
  };
}
