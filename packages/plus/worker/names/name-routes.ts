import { bounded, jsonBody } from '@kromatv/relay-grant';
import { Hono } from 'hono';
import { monthStart } from '../calendar';
import { atPace, type PaceEnv } from '../caller-pace';
import { type HearingEnv, heard } from '../heard';
import { NameRequest, ServerEnvelope } from '../schemas';
import { type Licence, limitOf, standingOf } from '../standing';
import { d1Store, type Store } from '../store';
import { claimName, hostAsked, type NamesEnv, namesOf } from './names';

/** What answering for a name takes from the Worker's settings. */
export type NameEnv = HearingEnv & NamesEnv & PaceEnv;

const MAX_NAME_BYTES = 4 * 1024;
const REFUSED = { 'asked-too-often': 429, 'no-names': 503 } as const;

async function carried(store: Store, server: string, now: number): Promise<Licence | null> {
  const held = await store.heldBy(server, monthStart(now));
  return held && !limitOf(held.licence.id, standingOf(held.licence, { ...held, now })).blocked
    ? held.licence
    : null;
}

/** `POST /`: a server with a licence says which account its certificate is asked from. */
export function nameRoutes() {
  const routes = new Hono<{ Bindings: NameEnv }>();
  routes.post('/', bounded(MAX_NAME_BYTES), jsonBody(ServerEnvelope), atPace, async (c) => {
    const now = Math.floor(Date.now() / 1000);
    const envelope = c.req.valid('json');
    const asked = await heard(c, { envelope, purpose: 'name', schema: NameRequest, now });
    if (asked instanceof Response) {
      return asked;
    }
    const names = namesOf(c.env);
    if (!names) {
      return c.json({ error: 'no-names' }, 503);
    }
    const { server } = envelope;
    const licence = await carried(d1Store(c.env.PLUS_DB), server, now);
    if (!licence) {
      return c.json({ error: 'no-licence' }, 403);
    }
    const named = await hostAsked(names, { server, chosen: licence.name }, asked.host);
    if (!named) {
      return c.json({ error: 'not-its-name' }, 403);
    }
    const claimed = await claimName(names, { server, ...named, account: asked.account, now });
    return typeof claimed === 'string'
      ? c.json({ error: claimed }, REFUSED[claimed])
      : c.json(claimed);
  });
  return routes;
}
