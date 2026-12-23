import type { RateLimit } from '@kromatv/relay-grant';
import type { Context } from 'hono';
import { country } from './country';
import type { Collector } from './env';
import { Forget, Ping, parse } from './schemas';

const hexOf = (byte: number): string => byte.toString(16).padStart(2, '0');

async function keyOf(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), hexOf).join('');
}

const spent = async (budget: RateLimit, caller: string) =>
  !(await budget.limit({ key: await keyOf(caller) })).success;

// A limiter on the source, for the one thing that actually costs: creating
// rows. An install that already has a row never reaches it.
async function mintsTooMany(c: Context<Collector>, id: string): Promise<boolean> {
  if (await c.get('store').has(id)) {
    return false;
  }
  return spent(c.env.NEW_ID_LIMIT, c.req.header('cf-connecting-ip') ?? 'unknown');
}

/** `POST /v1/ping`: one install says it is running. */
export async function takePing(c: Context<Collector>): Promise<Response> {
  const body = parse(c.get('body'), Ping);
  if (!body.ok) {
    return c.json({ error: body.error }, 400);
  }
  const ping = body.value;

  // Keyed on the install rather than the address, so one server behind a
  // shared address cannot be silenced by another, and so a retry is cheap
  // while a flood is not.
  if (await spent(c.env.PING_LIMIT, ping.id)) {
    return c.json({ error: 'too many pings for this install' }, 429);
  }
  if (await mintsTooMany(c, ping.id)) {
    return c.json({ error: 'too many new installs from here' }, 429);
  }

  await c.get('store').upsert(ping, country(c.req.raw), c.get('now'));
  return c.json({ ok: true });
}

/** `POST /v1/forget`: an install erases itself. Answered the same way whether the
 * row was there or not, so this cannot be asked twice to learn whether an id
 * exists. */
export async function forgetInstall(c: Context<Collector>): Promise<Response> {
  const body = parse(c.get('body'), Forget);
  if (!body.ok) {
    return c.json({ error: body.error }, 400);
  }

  const { id } = body.value;
  if (await spent(c.env.PING_LIMIT, id)) {
    return c.json({ error: 'too many requests for this install' }, 429);
  }

  await c.get('store').forget(id);
  return c.json({ ok: true });
}
