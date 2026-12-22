import { log } from '@kromatv/relay-grant';
import { dayOf } from '../calendar';
import type { D1Database } from '../database';
import { Relays } from '../schemas';
import { GRACE_SECS } from '../standing';
import { hostOf } from './host';
import { type NameStore, nameStore, type Stale } from './name-store';
import { type Zone, zoneWith } from './zone';

const SETTLE_SECS = 30;
const MOST_AT_ONCE = 20;
const KEEP_UNSHOWN_SECS = 90 * 24 * 60 * 60;

/** The names of the servers: the zone they are in, where the relays are, and who asked. */
export interface Names {
  zone: Zone;
  domain: string;
  ips: readonly string[];
  store: NameStore;
}

/** The settings names are made of. */
export interface NamesEnv {
  PLUS_DB: D1Database;
  RELAYS: unknown;
  RELAY_ZONE: string;
  /** Cloudflare's id of `RELAY_ZONE`, and a token that may edit its DNS and nothing else. */
  RELAY_ZONE_ID?: string;
  RELAY_ZONE_TOKEN?: string;
}

/** What the Worker's settings make of it, or null when it has no zone to write in. */
export function namesOf(env: NamesEnv): Names | null {
  const { RELAY_ZONE_ID: id, RELAY_ZONE_TOKEN: token, RELAY_ZONE: domain } = env;
  const ips = Array.from(Relays.parse(env.RELAYS).values()).flatMap((relay) => relay.ips);
  return id && token && domain && ips.length > 0
    ? { zone: zoneWith(token, id), domain, ips, store: nameStore(env.PLUS_DB) }
    : null;
}

async function correct({ zone, domain, ips, store }: Names, stale: Stale): Promise<void> {
  const { server, account, wanted } = stale;
  const host = await hostOf(server, domain);
  await (wanted === null ? zone.hide(host) : zone.show({ host, account, ips }));
  await store.nowShown(server, wanted);
}

/** Has the zone show the name of every server that has a licence, at the relays there are now,
 *  and of no other: of one server, or of as many as one run may correct. Answers how many
 *  names were wrong. What fails stays wrong, and the next run finds it again. */
export async function correctNames(
  names: Names,
  now: number,
  server: string | null = null,
): Promise<number> {
  const stale = await names.store.stale({
    prefix: `${names.ips.join(' ')} `,
    endedBefore: now - GRACE_SECS,
    server,
    most: MOST_AT_ONCE,
  });
  const corrected = await Promise.allSettled(stale.map((each) => correct(names, each)));
  const failed = corrected.find((each) => each.status === 'rejected');
  if (failed) {
    throw failed.reason;
  }
  return stale.length;
}

export interface Claim {
  server: string;
  account: string;
  now: number;
}

/** Publishes that `account` alone may have a certificate signed for the server's name. Answers
 *  its host and how long the zone's servers take to say so, or null when the server asked too
 *  often today. */
export async function claimName(names: Names, { server, account, now }: Claim) {
  if (!(await names.store.ask({ server, account, now, day: dayOf(now) }))) {
    return null;
  }
  const wrong = await correctNames(names, now, server);
  return { host: await hostOf(server, names.domain), wait: wrong > 0 ? SETTLE_SECS : 0 };
}

/** Has the zone follow what just changed about one server, or about any. A failure is logged
 *  and nothing more: the next request or the next night finds the same names wrong again. */
export async function follow(env: NamesEnv, server: string | null, now: number): Promise<void> {
  try {
    const names = namesOf(env);
    await (names && correctNames(names, now, server));
  } catch (failure) {
    log('plus.names', { message: String(failure) });
  }
}

/** The nightly run: corrects names, and forgets the servers whose certificate ended since. */
export async function sweepNames(env: NamesEnv, now: number): Promise<void> {
  await follow(env, null, now);
  await nameStore(env.PLUS_DB).forget(now - KEEP_UNSHOWN_SECS);
}
