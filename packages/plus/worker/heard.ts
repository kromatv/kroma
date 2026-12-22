import { networkOf, type RateLimit } from '@kromatv/relay-grant';
import type { Context } from 'hono';
import type { z } from 'zod';
import { opened } from './envelope';
import type { Purpose } from './identity';
import { REQUEST_WINDOW_SECS, type ServerEnvelope } from './schemas';

export interface HearingEnv {
  PUBLIC_URL: string;
  CALLER_LIMIT: RateLimit;
}

/** What a server sent, and what it must be for this service to act on it. */
export interface Letter<T> {
  envelope: ServerEnvelope;
  purpose: Purpose;
  schema: z.ZodType<T>;
  now: number;
}

type Served<E extends HearingEnv> = Context<{ Bindings: E }>;

async function isFlooding<E extends HearingEnv>(c: Served<E>): Promise<boolean> {
  const key = networkOf(c.req.header('cf-connecting-ip') ?? 'unknown');
  const { success } = await c.env.CALLER_LIMIT.limit({ key });
  return !success;
}

/** What the server asked, once it is certain that it asked this service, for this purpose and
 *  just now. Otherwise the refusal to answer it with. */
export async function heard<T extends { to: string; ts: number }, E extends HearingEnv>(
  c: Served<E>,
  { envelope, purpose, schema, now }: Letter<T>,
): Promise<T | Response> {
  if (await isFlooding(c)) {
    return c.json({ error: 'too-many-requests' }, 429);
  }
  const { server: publicKey, payload: text, signature } = envelope;
  const asked = await opened({ publicKey, purpose, text, signature, schema });
  if (asked?.to !== new URL(c.env.PUBLIC_URL).host) {
    return c.json({ error: 'not-signed' }, 401);
  }
  return Math.abs(now - asked.ts) > REQUEST_WINDOW_SECS
    ? c.json({ error: 'clock', now }, 400)
    : asked;
}
