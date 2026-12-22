import { b64url } from '@kromatv/relay-grant';
import { z } from 'zod';
import worker from '../index';
import { hashOf } from '../licence-key';
import { NOW, type Service } from '../test-support';

export const ORIGIN = 'https://plus.kroma.tv';
export const DOOR = '/operator/door';
const P256 = { name: 'ECDSA', namedCurve: 'P-256' };
const ES256 = { name: 'ECDSA', hash: 'SHA-256' };
const UNLOCKED = 0x05;

/** What a page makes a device sign, and how the device was held when it did. */
export interface Signing {
  challenge: string;
  type?: string;
  origin?: string;
  host?: string;
  flags?: number;
}

/** A phone that keeps one passkey. */
export interface Device {
  id: string;
  publicKey: string;
  /** What its browser answers to the page, as JSON. */
  sign(signing: Signing): Promise<string>;
}

const Asked = z.looseObject({ challenge: z.string() });

const utf8 = new TextEncoder();

function integer(half: Uint8Array): number[] {
  const digits = [...half];
  while (digits[0] === 0 && digits.length > 1) {
    digits.shift();
  }
  const value = (digits[0] ?? 0) > 0x7f ? [0, ...digits] : digits;
  return [0x02, value.length, ...value];
}

const derOf = (raw: Uint8Array) => {
  const body = [...integer(raw.subarray(0, 32)), ...integer(raw.subarray(32))];
  return Uint8Array.from([0x30, body.length, ...body]);
};

/** A new device, whose passkey no service knows yet. */
export async function device(): Promise<Device> {
  const pair = await crypto.subtle.generateKey(P256, true, ['sign', 'verify']);
  const id = b64url(crypto.getRandomValues(new Uint8Array(16)));
  return {
    id,
    publicKey: b64url(await crypto.subtle.exportKey('spki', pair.publicKey)),
    async sign({ challenge, type = 'webauthn.get', origin = ORIGIN, host, flags = UNLOCKED }) {
      const client = utf8.encode(JSON.stringify({ type, challenge, origin, crossOrigin: false }));
      const site = await crypto.subtle.digest('SHA-256', utf8.encode(host ?? 'plus.kroma.tv'));
      const held = Uint8Array.from([...new Uint8Array(site), flags, 0, 0, 0, 0]);
      const hashed = new Uint8Array(await crypto.subtle.digest('SHA-256', client));
      const signed = Uint8Array.from([...held, ...hashed]);
      const raw = new Uint8Array(await crypto.subtle.sign(ES256, pair.privateKey, signed));
      const response = {
        clientDataJSON: b64url(client),
        authenticatorData: b64url(held),
        signature: b64url(derOf(raw)),
      };
      return JSON.stringify({ id, type: 'public-key', response });
    },
  };
}

/** Lets `phone` in as if it had taken an invitation. */
export async function knows(plus: Service, { id, publicKey }: Device): Promise<void> {
  await plus.db
    .prepare('INSERT INTO passkeys (id, public_key, created_at) VALUES (?1, ?2, ?3)')
    .bind(id, publicKey, NOW)
    .run();
}

/** Leaves an invitation that runs until `expiresAt`. */
export async function invited(plus: Service, token: string, expiresAt: number): Promise<void> {
  await plus.db
    .prepare('INSERT INTO invitations (hash, expires_at) VALUES (?1, ?2)')
    .bind(await hashOf(token), expiresAt)
    .run();
}

/** A form of the operator's, with the headers that are not what its own page sends. */
interface Filled {
  path: string;
  fields?: Record<string, string>;
  headers?: Record<string, string>;
}

/** Opens a page of the operator's. */
export const visit = (plus: Service, path: string, headers: Record<string, string> = {}) =>
  worker.fetch(new Request(`${ORIGIN}${path}`, { headers }), plus.env);

/** Sends a form of the operator's from its own page. */
export function send(plus: Service, { path, fields = {}, headers: more }: Filled) {
  const body = new URLSearchParams(fields).toString();
  const headers = {
    'content-type': 'application/x-www-form-urlencoded',
    'content-length': String(body.length),
    origin: ORIGIN,
    ...more,
  };
  return worker.fetch(new Request(`${ORIGIN}${path}`, { method: 'POST', headers, body }), plus.env);
}

/** What a page of the door asks the browser for. */
export async function askedBy(plus: Service, path = DOOR) {
  const page = await (await visit(plus, path)).text();
  const asked = /data-asked="([^"]+)"/.exec(page)?.[1] ?? '';
  return Asked.parse(JSON.parse(asked.replaceAll('&quot;', '"')));
}

/** Signs `phone` in and answers its cookie. */
export async function enter(plus: Service, phone: Device): Promise<string> {
  const { challenge } = await askedBy(plus);
  const credential = await phone.sign({ challenge });
  const response = await send(plus, { path: DOOR, fields: { credential } });
  return response.headers.get('set-cookie')?.split(';')[0] ?? '';
}
