import { bounded, jsonBody } from '@kromatv/relay-grant';
import { Hono } from 'hono';
import { monthStart } from '../calendar';
import { atPace, type PaceEnv } from '../caller-pace';
import { type HearingEnv, heard } from '../heard';
import { NameRequest, ServerEnvelope } from '../schemas';
import { limitOf, standingOf } from '../standing';
import { d1Store, type Store } from '../store';
import { claimName, type NamesEnv, namesOf } from './names';

/** What answering for a name takes from the Worker's settings. */
export type NameEnv = HearingEnv & NamesEnv & PaceEnv;

const MAX_NAME_BYTES = 4 * 1024;

async function isCarried(store: Store, server: string, now: number): Promise<boolean> {
  const held = await store.heldBy(server, monthStart(now));
  return (
    held !== null && !limitOf(held.licence.id, standingOf(held.licence, { ...held, now })).blocked
  );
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
    if (!(await isCarried(d1Store(c.env.PLUS_DB), server, now))) {
      return c.json({ error: 'no-licence' }, 403);
    }
    const claimed = await claimName(names, { server, account: asked.account, now });
    return claimed ? c.json(claimed) : c.json({ error: 'asked-too-often' }, 429);
  });
  return routes;
}
