import { buy, manage } from './billing/till';
import { monthStart } from './calendar';
import type { Answer, Desk, Network, Way } from './desk';
import { hashOf, newLicenceKey } from './licence-key';
import { mintPass } from './pass';
import type { ServerRequest } from './schemas';
import { type Licence, limitOf } from './standing';
import type { Rekey } from './store';
import { viewOf } from './view';

const MOVE_WINDOW_SECS = 30 * 24 * 60 * 60;
const MAX_MOVES = 5;

type Asked<Act extends ServerRequest['act']> = Extract<ServerRequest, { act: Act }>;

const NO_LICENCE: Answer = { status: 200, body: { relay: null, licence: null } };

function wayWith(pass: string, { zone, names, relays }: Network): Way {
  const listed = Array.from(relays, ([name, { address, key }]) => ({ name, address, key }));
  return { pass, zone, names, relays: listed };
}

async function admit(desk: Desk, server: string): Promise<Answer> {
  const { store, issuer, now } = desk;
  const held = await store.heldBy(server, monthStart(now));
  if (!held) {
    return NO_LICENCE;
  }
  const licence = viewOf(held, now);
  const { bps, blocked } = limitOf(held.licence.id, licence.standing);
  if (blocked) {
    return { status: 200, body: { relay: null, licence } };
  }
  const pass = await mintPass(issuer, { licence: held.licence.id, server, bps, now });
  return { status: 200, body: { relay: wayWith(pass, desk.network), licence } };
}

async function refusedMove(
  { store, now }: Desk,
  server: string,
  licence: Licence,
): Promise<Answer | null> {
  if (await store.heldBy(server, monthStart(now))) {
    return { status: 409, body: { error: 'already-licensed' } };
  }
  const limit = { since: now - MOVE_WINDOW_SECS, most: MAX_MOVES };
  const isCounted = await store.countMove(licence.id, now, limit);
  return isCounted ? null : { status: 429, body: { error: 'moved-too-often' } };
}

async function activate(desk: Desk, server: string, asked: Asked<'activate'>): Promise<Answer> {
  const licence = await desk.store.withKey(await hashOf(asked.key));
  if (!licence) {
    return { status: 404, body: { error: 'unknown-key' } };
  }
  if (licence.server !== server) {
    const refused = await refusedMove(desk, server, licence);
    if (refused) {
      return refused;
    }
    await desk.store.assign(licence.id, server);
  }
  return admit(desk, server);
}

async function newKey(
  server: string,
  askedAt: number,
  change: (rekey: Rekey) => Promise<boolean>,
): Promise<Answer> {
  const key = newLicenceKey();
  const isChanged = await change({ server, keyHash: await hashOf(key), askedAt });
  return isChanged
    ? { status: 200, body: { key } }
    : { status: 409, body: { error: 'no-licence-or-already-asked' } };
}

/** Answers what `server` asked. The caller has checked that `server` signed it. */
export async function answer(desk: Desk, server: string, asked: ServerRequest): Promise<Answer> {
  if (asked.act === 'pass') {
    return admit(desk, server);
  }
  if (asked.act === 'activate') {
    return activate(desk, server, asked);
  }
  if (asked.act === 'buy') {
    return buy(desk, server, asked.plan);
  }
  if (asked.act === 'manage') {
    return manage(desk, server);
  }
  const { changeKey, release } = desk.store;
  return newKey(server, asked.ts, asked.act === 'key' ? changeKey : release);
}
