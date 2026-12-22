import { b64url, fromB64url, fromB64urlOrNull } from '@kromatv/relay-grant';

const CONTEXT = 'kroma-identity/1';
const LENGTH_BYTES = 4;

// RFC 8410: the PKCS #8 wrapping of a 32-byte Ed25519 seed. WebCrypto imports
// no bare seed.
const PKCS8_PREFIX = Uint8Array.from([
  0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20,
]);

export type Purpose = 'pass' | 'plus' | 'usage';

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

/** The signing key a 32-byte seed in base64url stands for. */
export function signingKey(seed: string): Promise<CryptoKey> {
  const secret = fromB64url(seed);
  const wrapped = new Uint8Array(PKCS8_PREFIX.length + secret.length);
  wrapped.set(PKCS8_PREFIX);
  wrapped.set(secret, PKCS8_PREFIX.length);
  return crypto.subtle.importKey('pkcs8', wrapped, 'Ed25519', false, ['sign']);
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
