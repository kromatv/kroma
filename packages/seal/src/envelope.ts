import { fromB64url } from './base64url';

/** The symmetric key both ends of a sealed channel hold. `id` names it in the
 * open, so a client that talks to several servers knows which key to try. */
export interface SealKey {
  id: string;
  key: string;
}

const VERSION = 'v1';
const NONCE_BYTES = 12;

/** The id of the key `sealed` was made with, or `null` when it is not a sealed
 * text this build knows how to read. */
export function sealedKeyId(sealed: string): string | null {
  const [version, id, blob, ...rest] = sealed.split('.');
  return version === VERSION && id && blob && rest.length === 0 ? id : null;
}

/** The JSON text inside `sealed`, or `null` when `key` did not seal it or a
 * byte of it changed on the way. */
export async function openSealed(key: SealKey, sealed: string): Promise<string | null> {
  if (sealedKeyId(sealed) !== key.id) {
    return null;
  }
  const header = `${VERSION}.${key.id}`;
  try {
    const blob = fromB64url(sealed.slice(header.length + 1));
    const raw = fromB64url(key.key);
    const cipher = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
    const json = await crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: blob.slice(0, NONCE_BYTES),
        additionalData: new TextEncoder().encode(header),
      },
      cipher,
      blob.slice(NONCE_BYTES),
    );
    return new TextDecoder().decode(json);
  } catch {
    return null;
  }
}
