import { sealedKind } from '@kromatv/relay-grant';
import type { Context, MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import type { D1Database } from '../database';
import { d1Keyring } from './keyring';

const COOKIE = 'operator';
const SESSION_SECS = 12 * 60 * 60;

/** What the operator's door is configured with: `PASS_SEED` also seals its sessions. */
export interface DoorEnv {
  PLUS_DB: D1Database;
  PASS_SEED: string;
  PUBLIC_URL: string;
}

interface Guarded {
  Bindings: DoorEnv;
}

const Session = sealedKind(
  'kroma-plus/operator/session',
  z.object({ e: z.number(), passkey: z.string() }),
);

const nowSecs = () => Math.floor(Date.now() / 1000);

/** Keeps whoever signed with `passkey` signed in on this browser, for half a day. */
export async function stay<E extends Guarded>(c: Context<E>, passkey: string): Promise<void> {
  const session = await Session.seal(c.env.PASS_SEED, { e: nowSecs() + SESSION_SECS, passkey });
  setCookie(c, COOKIE, session, {
    prefix: 'host',
    httpOnly: true,
    sameSite: 'Strict',
    maxAge: SESSION_SECS,
  });
}

/** Signs this browser out. */
export function leave<E extends Guarded>(c: Context<E>): void {
  deleteCookie(c, COOKIE, { prefix: 'host' });
}

async function isIn(c: Context<Guarded>): Promise<boolean> {
  const cookie = getCookie(c, COOKIE, 'host');
  const session = cookie && (await Session.open(c.env.PASS_SEED, cookie, nowSecs()));
  return session ? (await d1Keyring(c.env.PLUS_DB).publicKeyOf(session.passkey)) !== null : false;
}

/** The middleware that sends anybody who is not signed in to the door. A passkey that was
 *  removed takes its sessions with it. */
export const signedIn: MiddlewareHandler<Guarded> = async (c, next) =>
  (await isIn(c)) ? next() : c.redirect('/operator/door', 303);
