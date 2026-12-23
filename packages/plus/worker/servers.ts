import { buy, manage } from './billing/till';
import { monthStart } from './calendar';
import type { Answer, Desk, Network, Way } from './desk';
import { timesOfPlaces } from './fleet/places';
import { type Seat, seatFor } from './fleet/seat';
import { hashOf, newLicenceKey } from './licence-key';
import { attach } from './names/attach';
import { rename } from './names/rename';
import { mintPass } from './pass';
import type { ServerRequest } from './schemas';
import { type Licence, limitOf } from './standing';
import type { Rekey } from './store';
import { viewOf } from './view';

const MOVE_WINDOW_SECS = 30 * 24 * 60 * 60;
const MAX_MOVES = 5;

type Asked<Act extends ServerRequest['act']> = Extract<ServerRequest, { act: Act }>;
type Choice = Asked<'name' | 'domain' | 'place'>;

const isChoice = (asked: ServerRequest): asked is Choice =>
  ['name', 'domain', 'place'].includes(asked.act);

const NO_LICENCE: Answer = { status: 200, body: { relay: null, licence: null } };

function wayOf(network: Network, { name, domain }: Licence, seat: Seat): Omit<Way, 'pass'> {
  const { relays, posts } = seat;
  return {
    zone: network.zone,
    names: network.names,
    relays,
    ...(name && { host: `${name}.${network.zone}` }),
    ...(domain && { domain }),
    ...(posts.length > 1 && { measure: { to: network.asks, posts } }),
  };
}

async function admit(desk: Desk, server: string): Promise<Answer> {
  const { store, issuer, now } = desk;
  const held = await store.heldBy(server, monthStart(now));
  if (!held) {
    return NO_LICENCE;
  }
  const seat = seatFor(desk.network.relays, held.licence, { from: desk.network.from, now });
  const place = { chosen: held.licence.place, at: seat.place, open: seat.open };
  const licence = { ...viewOf(held, now), place };
  const { bps, blocked } = limitOf(held.licence.id, licence.standing);
  if (blocked) {
    return { status: 200, body: { relay: null, licence } };
  }
  const way = wayOf(desk.network, held.licence, seat);
  const hosts = [way.host, way.domain].filter((host) => host !== undefined);
  const pass = await mintPass(issuer, { licence: held.licence.id, server, bps, hosts, now });
  await store.told(held.licence.id, now, seat.place ?? held.licence.ledTo);
  return { status: 200, body: { relay: { pass, ...way }, licence } };
}

async function refusedMove(
  { store, now }: Desk,
  server: string,
  licence: Licence,
): Promise<Answer | null> {
  if (await store.heldBy(server, monthStart(now))) {
    return { status: 409, body: { error: 'already-licensed' } };
  }
  const limit = { what: 'server', since: now - MOVE_WINDOW_SECS, most: MAX_MOVES } as const;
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
    if (licence.server && licence.customer) {
      desk.onMove(licence.customer);
    }
  }
  return admit(desk, server);
}

async function choose(desk: Desk, server: string, asked: Choice): Promise<Answer> {
  const licence = (await desk.store.heldBy(server, monthStart(desk.now)))?.licence;
  if (!licence) {
    return NO_LICENCE;
  }
  if (asked.act === 'place') {
    await desk.store.putIn(licence.id, asked.place);
    return admit(desk, server);
  }
  const refused = await (asked.act === 'name'
    ? rename(desk, licence, asked.name)
    : attach(desk, licence, { server, domain: asked.domain }));
  return refused ?? admit(desk, server);
}

async function note(desk: Desk, server: string, { times }: Asked<'times'>): Promise<Answer> {
  const held = await desk.store.heldBy(server, monthStart(desk.now));
  if (!held) {
    return NO_LICENCE;
  }
  await desk.store.timed(held.licence.id, timesOfPlaces(times));
  return { status: 200, body: { noted: true } };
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
  if (isChoice(asked)) {
    return choose(desk, server, asked);
  }
  if (asked.act === 'times') {
    return note(desk, server, asked);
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
