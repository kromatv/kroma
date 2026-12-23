import { fromB64url, logFailure, quietly } from '@kromatv/relay-grant';
import { z } from 'zod';
import { freeRoom } from '../billing/room';
import type { D1Database } from '../database';
import { newKey, publicKeyOf } from '../identity';
import { type EmailSender, postmanOf, SUPPORT } from '../mail/postman';
import { SOLD_PLANS } from '../plans';
import { firstStart } from './first-start';
import { fleetLetter, type News } from './fleet-letter';
import { type Hetzner, hetznerWith, type Machine } from './hetzner';
import { type Made, type MachineStore, machineStore } from './machine-store';
import { programLine } from './program';

const DAY_SECS = 24 * 60 * 60;
/** How long a new relay may take until its first report. */
const BIRTH_SECS = 30 * 60;
/** What one machine may be sold for, in terabytes a month: Hetzner's twenty are decimal, and
 *  count what a film is wrapped in. */
const ROOM_TB = 17;
const BUSY_BPS = 600_000_000;
const BIGGEST_PLAN = Math.max(...Object.values(SOLD_PLANS).map(({ monthlyBytes }) => monthlyBytes));

const Most = z.number().int().nonnegative().default(0);

/** The settings relays are set up with. */
export interface FleetEnv {
  PLUS_DB: D1Database;
  EMAIL: EmailSender;
  PUBLIC_URL: string;
  PASS_SEED: string;
  RELAY_ZONE: string;
  /** The machines there may be at once. None are made when it is left out. */
  MOST_MACHINES?: unknown;
  /** What a relay runs. No machine is made while none is named. */
  RELAY_PROGRAM?: unknown;
  HETZNER_TOKEN?: string;
}

interface Watch {
  env: FleetEnv;
  store: MachineStore;
  tell: (what: { news: News; relay: string; why?: string }) => Promise<void>;
  now: number;
}

function watchOf(env: FleetEnv, now: number): Watch {
  const post = postmanOf(env.EMAIL);
  const operator = new URL('/operator', env.PUBLIC_URL).href;
  return {
    env,
    store: machineStore(env.PLUS_DB),
    tell: (what) => quietly('plus.letter', post(SUPPORT, fleetLetter(what, operator))),
    now,
  };
}

const isGone = ({ opened_at: opened, leaving_at: leaving }: Made, now: number): boolean =>
  leaving !== null && (opened === null || leaving <= now - DAY_SECS);

/** Writes down where the relay on `machine` is, and gives back one that nobody needs any more. */
async function tendOne(
  { store, tell, now }: Watch,
  { hetzner, relay, machine }: { hetzner: Hetzner; relay: Made; machine: Machine },
): Promise<void> {
  if (relay.ip !== machine.ip) {
    await store.standsAt(relay.name, machine.ip);
  }
  const isStillborn =
    relay.opened_at === null && relay.leaving_at === null && relay.made_at <= now - BIRTH_SECS;
  if (isStillborn) {
    await store.leave(relay.name, now);
    await tell({ news: 'stillborn', relay: relay.name });
  }
  if (isStillborn || isGone(relay, now)) {
    await hetzner.giveBack(machine.id);
  }
}

/** Whether one more relay is needed and has a program to run, and none was asked for today. */
async function isShort({ env, store, now }: Watch, relays: readonly Made[]): Promise<boolean> {
  if (programLine(env.RELAY_PROGRAM) === null) {
    return false;
  }
  if (relays.some(({ made_at: made }) => made > now - DAY_SECS)) {
    return false;
  }
  const free = await freeRoom(env.PLUS_DB, now);
  return free < BIGGEST_PLAN || (await store.load(now)) > BUSY_BPS;
}

function nextName(relays: readonly Made[]): string {
  const taken = new Set(relays.map(({ name }) => name));
  let number = 1;
  while (taken.has(`eu${number}`)) {
    number += 1;
  }
  return `eu${number}`;
}

async function scriptFor({ PUBLIC_URL, PASS_SEED, RELAY_ZONE }: FleetEnv, relay: Relay) {
  return firstStart({
    name: relay.name,
    zone: RELAY_ZONE,
    issuer: await publicKeyOf(PASS_SEED),
    reports: new URL('/v1/relay/usage', PUBLIC_URL).href,
    programs: new URL('/v1/relay/program', PUBLIC_URL).href,
    seed: btoa(String.fromCodePoint(...fromB64url(relay.seed))),
  });
}

interface Relay {
  name: string;
  seed: string;
}

/** Sets a relay up on a machine of its own. It is written down first, so that a machine nobody
 *  heard of the making of is still found by its name, and given back. */
async function setUp({ env, store, tell, now }: Watch, hetzner: Hetzner, name: string) {
  const { seed, publicKey } = await newKey();
  await store.plan({ name, key: publicKey, roomTb: ROOM_TB }, now);
  try {
    const { ip } = await hetzner.make(name, await scriptFor(env, { name, seed }));
    await store.standsAt(name, ip);
    await tell({ news: 'made', relay: name });
  } catch (error) {
    logFailure('plus.fleet', error);
    await store.leave(name, now);
    await tell({ news: 'refused', relay: name, why: error instanceof Error ? error.message : '' });
  }
}

/** Looks after the relays: tells of one that fell silent, gives back the machine of one that
 *  left, and rents another when there is too little room to sell or too much traffic, never more
 *  than `MOST_MACHINES` at once nor than one a day. */
export async function tendFleet(env: FleetEnv, now: number): Promise<void> {
  const watch = watchOf(env, now);
  const silent = await watch.store.newlySilent(now);
  await Promise.all(silent.map((relay) => watch.tell({ news: 'silent', relay })));
  if (!env.HETZNER_TOKEN) {
    return;
  }
  const hetzner = hetznerWith(env.HETZNER_TOKEN);
  const [machines, relays] = await Promise.all([hetzner.machines(), watch.store.made()]);
  await Promise.all(
    machines.map(async (machine) => {
      const relay = relays.find(({ name }) => name === machine.name);
      return relay && tendOne(watch, { hetzner, relay, machine });
    }),
  );
  if (machines.length < Most.parse(env.MOST_MACHINES) && (await isShort(watch, relays))) {
    await setUp(watch, hetzner, nextName(relays));
  }
}
