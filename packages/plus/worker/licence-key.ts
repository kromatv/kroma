import { b64url } from '@kromatv/relay-grant';
import { z } from 'zod';

// Crockford's base32: no I, L, O or U, so a key read off a screen has one spelling.
const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const PREFIX = 'KROMA';
const GROUPS = 5;
const GROUP_LENGTH = 5;
const ID_BYTES = 16;

function spelled(typed: string): string {
  return typed
    .toUpperCase()
    .replaceAll(/[\s-]/g, '')
    .replace(new RegExp(`^${PREFIX}`), '')
    .replaceAll('O', '0')
    .replaceAll(/[IL]/g, '1');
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
  .pipe(z.string().regex(new RegExp(`^[${ALPHABET}]{${GROUPS * GROUP_LENGTH}}$`), 'not a key'))
  .transform(grouped);

/** A new licence key: 125 random bits, `KROMA-` and five groups of five. */
export function newLicenceKey(): string {
  const random = crypto.getRandomValues(new Uint8Array(GROUPS * GROUP_LENGTH));
  const characters = Array.from(random, (byte) => ALPHABET.charAt(byte % ALPHABET.length));
  return grouped(characters.join(''));
}

/** A new licence id. Random, so it says nothing about who bought it or when. */
export function newLicenceId(): string {
  return `lic_${b64url(crypto.getRandomValues(new Uint8Array(ID_BYTES)))}`;
}

/** What is stored of a key. A plain hash holds because the key is 125 random bits. */
export async function hashOf(key: string): Promise<string> {
  return b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key)));
}
