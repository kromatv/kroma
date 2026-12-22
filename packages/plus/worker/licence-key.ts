import { b64url, fromB64url } from '@kromatv/relay-grant';
import { z } from 'zod';

const CROCKFORD_BASE32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const PREFIX = 'KROMA';
const GROUPS = 5;
const GROUP_LENGTH = 5;
const ID_BYTES = 16;
const HMAC = { name: 'HMAC', hash: 'SHA-256' };

const utf8 = new TextEncoder();

function spelled(typed: string): string {
  return typed
    .toUpperCase()
    .replaceAll(/[\s-]/g, '')
    .replace(new RegExp(`^${PREFIX}`), '')
    .replaceAll('O', '0')
    .replaceAll(/[IL]/g, '1');
}

function lettered(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => CROCKFORD_BASE32.charAt(byte % CROCKFORD_BASE32.length)).join(
    '',
  );
}

function grouped(characters: string): string {
  const groups = Array.from({ length: GROUPS }, (_, at) =>
    characters.slice(at * GROUP_LENGTH, (at + 1) * GROUP_LENGTH),
  );
  return [PREFIX, ...groups].join('-');
}

/** A licence key as a person types it: any case, with or without its dashes. */
export const LicenceKey = z
  .string()
  .max(64)
  .transform(spelled)
  .pipe(
    z.string().regex(new RegExp(`^[${CROCKFORD_BASE32}]{${GROUPS * GROUP_LENGTH}}$`), 'not a key'),
  )
  .transform(grouped);

/** A new licence key: 125 random bits, `KROMA-` and five groups of five. */
export function newLicenceKey(): string {
  return grouped(lettered(crypto.getRandomValues(new Uint8Array(GROUPS * GROUP_LENGTH))));
}

/** The first key of the licence `subscription` pays for: the same one however often it is worked
 *  out, so its buyer can be shown it again, and out of reach without `seed`. */
export async function firstKeyOf(subscription: string, seed: string): Promise<string> {
  const secret = await crypto.subtle.importKey('raw', fromB64url(seed), HMAC, false, ['sign']);
  const text = utf8.encode(`kroma-plus/first-key/${subscription}`);
  const mark = await crypto.subtle.sign('HMAC', secret, text);
  return grouped(lettered(new Uint8Array(mark, 0, GROUPS * GROUP_LENGTH)));
}

/** A new licence id. Random, so it says nothing about who bought it or when. */
export function newLicenceId(): string {
  return `lic_${b64url(crypto.getRandomValues(new Uint8Array(ID_BYTES)))}`;
}

/** What is stored of a key. A plain hash holds because the key is 125 random bits. */
export async function hashOf(key: string): Promise<string> {
  return b64url(await crypto.subtle.digest('SHA-256', utf8.encode(key)));
}
