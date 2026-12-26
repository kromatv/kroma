import { z } from 'zod';
import { base64 } from './text.ts';

const SIGNATURE_CONTEXT = 'kroma-module-signature/1';

/** An Ed25519 public key as a registry publishes it: `ed25519-<base64>` of its 32 bytes. */
export const PublicKey = z
  .string()
  .regex(/^ed25519-[A-Za-z0-9+/]{43}=$/, 'not an ed25519 public key');

/** An author's Ed25519 signature over one artifact: `value` is the base64 of the
 *  64-byte signature `publicKey` made over {@link signedMessage}. */
export const ArtifactSignature = z.object({
  publicKey: PublicKey,
  value: z.string().regex(/^[A-Za-z0-9+/]{86}==$/, 'not an ed25519 signature'),
});
export type ArtifactSignature = z.infer<typeof ArtifactSignature>;

/** What an artifact signature covers, one line each: the context, the module id,
 *  the version, and the bundle's sha256 in lowercase hex. */
export function signedMessage(id: string, version: string, sha256Hex: string): Uint8Array {
  return new TextEncoder().encode(
    [SIGNATURE_CONTEXT, id, version, sha256Hex.toLowerCase()].join('\n'),
  );
}

function bytesOf(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text), (c) => Number(c.codePointAt(0)));
}

/** Whether `signature` is its key's signature over `message`. */
export async function verifySignature(
  signature: ArtifactSignature,
  message: Uint8Array,
): Promise<boolean> {
  const raw = bytesOf(signature.publicKey.slice('ed25519-'.length));
  const key = await crypto.subtle.importKey('raw', raw, { name: 'Ed25519' }, false, ['verify']);
  return crypto.subtle.verify(
    { name: 'Ed25519' },
    key,
    bytesOf(signature.value),
    Uint8Array.from(message),
  );
}

/** The hex sha256 an `sha256-<base64>` integrity names. */
export function hexFromSri(integrity: string): string {
  return [...bytesOf(integrity.slice('sha256-'.length))]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** An Ed25519 public key's 32 raw bytes in the form a registry publishes. */
export function publicKeyText(raw: Uint8Array): string {
  return `ed25519-${base64(raw)}`;
}
