import { fromB64urlOrNull } from '@kromatv/relay-grant';
import { z } from 'zod';

const HASH_BYTES = 32;
const HALF_BYTES = 32;
const SEQUENCE = 0x30;
const INTEGER = 0x02;
const HEADER_BYTES = 2;
const IS_PRESENT = 0x01;
const IS_VERIFIED = 0x04;

const P256 = { name: 'ECDSA', namedCurve: 'P-256' };

type Bytes = Uint8Array<ArrayBuffer>;

const Bytes = z.string().transform((text, context): Bytes => {
  const bytes = fromB64urlOrNull(text);
  if (!bytes) {
    context.addIssue('not base64url');
    return z.NEVER;
  }
  return bytes;
});

/** What a browser hands over when a passkey signs, as `PublicKeyCredential.toJSON` writes it. */
export const Assertion = z.object({
  id: z.string(),
  response: z.object({ clientDataJSON: Bytes, authenticatorData: Bytes, signature: Bytes }),
});
export type Assertion = z.infer<typeof Assertion>;

const ClientData = z.object({
  type: z.literal('webauthn.get'),
  challenge: z.string(),
  origin: z.string(),
});

const sha256 = async (bytes: Bytes) => new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));

const isSame = (left: Bytes, right: Bytes) =>
  left.length === right.length && left.every((byte, at) => byte === right[at]);

/** The key in `publicKey`, an ES256 one in base64url SPKI, or `null` when it is not that. */
export async function passkeyOf(publicKey: string): Promise<CryptoKey | null> {
  const bytes = fromB64urlOrNull(publicKey);
  try {
    return bytes && (await crypto.subtle.importKey('spki', bytes, P256, false, ['verify']));
  } catch {
    return null;
  }
}

function half(der: Bytes, at: number): Bytes | null {
  const end = at + HEADER_BYTES + (der[at + 1] ?? 0);
  const digits = der.subarray(at + HEADER_BYTES, end);
  const value = digits[0] === 0 ? digits.subarray(1) : digits;
  if (der[at] !== INTEGER || end > der.length || value.length > HALF_BYTES) {
    return null;
  }
  const padded = new Uint8Array(HALF_BYTES);
  padded.set(value, HALF_BYTES - value.length);
  return padded;
}

function joined(first: Bytes, second: Bytes): Bytes {
  const both = new Uint8Array(first.length + second.length);
  both.set(first);
  both.set(second, first.length);
  return both;
}

function rawSignature(der: Bytes): Bytes | null {
  const first = half(der, HEADER_BYTES);
  const second = half(der, HEADER_BYTES * 2 + (der[HEADER_BYTES + 1] ?? 0));
  return der[0] === SEQUENCE && first && second ? joined(first, second) : null;
}

async function isAttended(authenticatorData: Bytes, host: string): Promise<boolean> {
  const site = await sha256(new TextEncoder().encode(host));
  const flags = authenticatorData[HASH_BYTES] ?? 0;
  const isUnlocked = (flags & IS_PRESENT) !== 0 && (flags & IS_VERIFIED) !== 0;
  return isUnlocked && isSame(authenticatorData.slice(0, HASH_BYTES), site);
}

function clientDataOf(bytes: Bytes) {
  try {
    return ClientData.safeParse(JSON.parse(new TextDecoder().decode(bytes))).data;
  } catch {
    return undefined;
  }
}

/** The challenge `key` signed for the page at `origin`, with its owner there and their device
 *  unlocked by them, or `null`. */
export async function signedChallenge(
  { response }: Assertion,
  key: CryptoKey,
  origin: string,
): Promise<string | null> {
  const { clientDataJSON, authenticatorData, signature } = response;
  const client = clientDataOf(clientDataJSON);
  const mark = rawSignature(signature);
  const isHere = await isAttended(authenticatorData, new URL(origin).hostname);
  if (!client || client.origin !== origin || !mark || !isHere) {
    return null;
  }
  const signed = joined(authenticatorData, await sha256(clientDataJSON));
  const ecdsa = { name: 'ECDSA', hash: 'SHA-256' };
  return (await crypto.subtle.verify(ecdsa, key, mark, signed)) ? client.challenge : null;
}
