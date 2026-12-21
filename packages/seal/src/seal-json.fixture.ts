import { b64url, fromB64url } from './base64url';
import type { SealKey } from './envelope';

const BLOCK_BYTES = 256;

const utf8 = new TextEncoder();

function padded(json: string): Uint8Array<ArrayBuffer> {
  const bytes = utf8.encode(json);
  const out = new Uint8Array(Math.ceil(bytes.length / BLOCK_BYTES) * BLOCK_BYTES).fill(0x20);
  out.set(bytes);
  return out;
}

/** What the server's `kroma-seal` makes of `json`. */
export async function sealJson(
  key: SealKey,
  json: string,
  iv = crypto.getRandomValues(new Uint8Array(12)),
): Promise<string> {
  const header = `v1.${key.id}`;
  const raw = fromB64url(key.key);
  const cipher = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt']);
  const sealed = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: utf8.encode(header) },
    cipher,
    padded(json),
  );
  return `${header}.${b64url(new Uint8Array([...iv, ...new Uint8Array(sealed)]))}`;
}
