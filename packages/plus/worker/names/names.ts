import { logFailure } from '@kromatv/relay-grant';
import { dayOf } from '../calendar';
import type { D1Database } from '../database';
import { Relays } from '../schemas';
import { hostOf } from './host';
import { type Ask, type NameStore, nameStore, type Stale } from './name-store';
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

async function correct({ zone, ips, store }: Names, stale: Stale): Promise<void> {
  const { host, account, wanted } = stale;
  await (wanted === null ? zone.hide(host) : zone.show({ host, account, ips }));
  await store.nowShown(host, wanted);
}

/** Has the zone show the last name each server with a licence asked for, at the relays there are
 *  now, and no other: of one server, or of as many as one run may correct. Answers how many
 *  names were wrong. What fails stays wrong, and the next run finds it again. */
export async function correctNames(
  names: Names,
  now: number,
  server: string | null = null,
): Promise<number> {
  const stale = await names.store.stale({
    prefix: `${names.ips.join(' ')} `,
    now,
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

/** Who asks for a host, and the name their licence chose, if it chose one. */
export interface Caller {
  server: string;
  chosen: string | null;
}

/** The host `server` asks for, its own when it does not say which, and the chosen name it is
 *  made of. Null for a host that is not this server's. */
export async function hostAsked(
  { domain }: Names,
  { server, chosen }: Caller,
  asked: string | undefined,
): Promise<Pick<Claim, 'host' | 'name'> | null> {
  const own = await hostOf(server, domain);
  if (asked === undefined || asked === own) {
    return { host: own, name: null };
  }
  return chosen !== null && asked === `${chosen}.${domain}` ? { host: asked, name: chosen } : null;
}

export type Claim = Omit<Ask, 'day'>;

/** Publishes that the claim's account alone may have a certificate signed for its host. Answers
 *  the host and how long the zone's servers take to say so, or null when the server asked too
 *  often today. */
export async function claimName(names: Names, claim: Claim) {
  const { server, host, now } = claim;
  if (!(await names.store.ask({ ...claim, day: dayOf(now) }))) {
    return null;
  }
  const wrong = await correctNames(names, now, server);
  return { host, wait: wrong > 0 ? SETTLE_SECS : 0 };
}

/** Has the zone follow what just changed about one server, or about any. A failure is logged
 *  and nothing more: the next request or the next night finds the same names wrong again. */
export async function follow(env: NamesEnv, server: string | null, now: number): Promise<void> {
  try {
    const names = namesOf(env);
    await (names && correctNames(names, now, server));
  } catch (error_) {
    logFailure('plus.names', error_);
  }
}

/** The nightly run: corrects names, and forgets the servers whose certificate ended since. */
export async function sweepNames(env: NamesEnv, now: number): Promise<void> {
  await follow(env, null, now);
  await nameStore(env.PLUS_DB).forget(now - KEEP_UNSHOWN_SECS);
}
