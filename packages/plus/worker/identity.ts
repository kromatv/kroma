import { b64url, fromB64url, fromB64urlOrNull } from '@kromatv/relay-grant';
import { z } from 'zod';

const CONTEXT = 'kroma-identity/1';
const LENGTH_BYTES = 4;

const PKCS8_ED25519_PREFIX = Uint8Array.from([
  0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20,
]);

export type Purpose = 'name' | 'pass' | 'plus' | 'usage';

const utf8 = new TextEncoder();

/** The bytes a signature for `purpose` is made over. `kroma-pass` builds the same ones. */
export function message(purpose: Purpose, text: string): Uint8Array<ArrayBuffer> {
  const parts = [CONTEXT, purpose, text].map((part) => utf8.encode(part));
  const size = parts.reduce((total, part) => total + LENGTH_BYTES + part.length, 0);
  const bytes = new Uint8Array(size);
  const view = new DataView(bytes.buffer);
  let at = 0;
  for (const part of parts) {
    view.setUint32(at, part.length);
    bytes.set(part, at + LENGTH_BYTES);
    at += LENGTH_BYTES + part.length;
  }
  return bytes;
}

const Jwk = z.object({ d: z.string(), x: z.string() });

function wrap(seed: string): Uint8Array<ArrayBuffer> {
  const secret = fromB64url(seed);
  const wrapped = new Uint8Array(PKCS8_ED25519_PREFIX.length + secret.length);
  wrapped.set(PKCS8_ED25519_PREFIX);
  wrapped.set(secret, PKCS8_ED25519_PREFIX.length);
  return wrapped;
}

/** The signing key a 32-byte seed in base64url stands for. */
export const signingKey = (seed: string): Promise<CryptoKey> =>
  crypto.subtle.importKey('pkcs8', wrap(seed), 'Ed25519', false, ['sign']);

const inside = async (key: CryptoKey) => Jwk.parse(await crypto.subtle.exportKey('jwk', key));

/** The public key of the one `seed` stands for, in base64url. */
export async function publicKeyOf(seed: string): Promise<string> {
  const key = await crypto.subtle.importKey('pkcs8', wrap(seed), 'Ed25519', true, ['sign']);
  return (await inside(key)).x;
}

const KeyPair = z.object({ privateKey: z.instanceof(CryptoKey) });

/** A new signing key, by its seed and its public half, both in base64url. */
export async function newKey(): Promise<{ seed: string; publicKey: string }> {
  const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
  const { d, x } = await inside(KeyPair.parse(pair).privateKey);
  return { seed: d, publicKey: x };
}

/** Signs `text` for `purpose`, in base64url. */
export async function sign(key: CryptoKey, purpose: Purpose, text: string): Promise<string> {
  return b64url(await crypto.subtle.sign('Ed25519', key, message(purpose, text)));
}

export interface Signed {
  publicKey: string;
  purpose: Purpose;
  text: string;
  signature: string;
}

/** Whether `publicKey` signed `text` for `purpose`. A malformed key or signature is a no. */
export async function isSigned({ publicKey, purpose, text, signature }: Signed): Promise<boolean> {
  const raw = fromB64urlOrNull(publicKey);
  const mark = fromB64urlOrNull(signature);
  if (!raw || !mark) {
    return false;
  }
  try {
    const key = await crypto.subtle.importKey('raw', raw, 'Ed25519', false, ['verify']);
    return await crypto.subtle.verify('Ed25519', key, mark, message(purpose, text));
  } catch {
    return false;
  }
}
