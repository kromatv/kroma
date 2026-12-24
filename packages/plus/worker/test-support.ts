import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { setImmediate as nextTurn } from 'node:timers/promises';
import { b64url } from '@kromatv/relay-grant';
import { vi } from 'vitest';
import { z } from 'zod';
import type { D1Database, D1Statement } from './database';
import { newGrant } from './grant';
import { message, type Purpose } from './identity';
import type { EmailSender } from './mail/postman';
import { d1Ledger } from './operator/ledger';
import type { PlanId } from './plans';
import { createApp, type Env } from './plus-worker';
import { d1Store, type Store } from './store';

export const NOW = 1_800_000_000;
export const DAY = 86_400;
export const HOST = 'plus.kroma.tv';
export const RELAY = 'fsn-1';
export const RELAY_ADDRESS = 'fsn-1.relay.test:443';
export const RELAY_IP = '192.0.2.7';

const MIGRATIONS = new URL('migrations/', import.meta.url);
const MOST_PATTERN_BYTES = 50;
const Bound = z.array(z.union([z.string(), z.number(), z.null()]));
const Pair = z.object({ seed: z.string(), public: z.string() });
const Vectors = z.object({
  issuer: Pair,
  server: Pair,
  relay: Pair,
  pass: z.object({ lic: z.string(), iat: z.number(), bps: z.number(), text: z.string() }),
  usage: z.object({ ts: z.number(), payload: z.string(), signature: z.string() }),
  name: z.object({ host: z.string(), payload: z.string(), signature: z.string() }),
});

/** The keys `kroma-pass` tests itself with, so both sides check the same signatures. */
export const VECTORS = Vectors.parse(
  JSON.parse(
    readFileSync(
      new URL('../../../server/crates/kroma-pass/vectors.json', import.meta.url),
      'utf8',
    ),
  ),
);

const Matched = z.object({ matched: z.number() });

function refuseLongPatterns(sqlite: DatabaseSync): void {
  const plain = new DatabaseSync(':memory:');
  const like = plain.prepare('SELECT CAST(?2 AS TEXT) LIKE ?1 AS matched');
  sqlite.function('like', (pattern, text) => {
    if (Buffer.byteLength(String(pattern)) > MOST_PATTERN_BYTES) {
      throw new Error('LIKE or GLOB pattern too complex');
    }
    return Matched.parse(like.get(String(pattern), String(text))).matched;
  });
}

/** The Worker's own schema and statements over a real SQLite, shaped like D1: an
 *  answer takes a while to come back, so requests made together overlap, and a
 *  pattern of more than fifty bytes is refused. */
export function database(): D1Database {
  const sqlite = new DatabaseSync(':memory:');
  refuseLongPatterns(sqlite);
  for (const name of readdirSync(MIGRATIONS).sort((a, b) => a.localeCompare(b))) {
    sqlite.exec(readFileSync(new URL(name, MIGRATIONS), 'utf8'));
  }
  const statement = (sql: string, values: unknown[]): D1Statement => ({
    bind: (...bound) => statement(sql, bound),
    run: async () => sqlite.prepare(sql).run(...Bound.parse(values)),
    async all() {
      const results = sqlite.prepare(sql).all(...Bound.parse(values));
      await nextTurn();
      return { results };
    },
  });
  return {
    prepare: (sql) => statement(sql, []),
    async batch(statements) {
      sqlite.exec('BEGIN');
      const ran = await Promise.allSettled(statements.map((each) => each.run()));
      const failed = ran.find((each) => each.status === 'rejected');
      sqlite.exec(failed ? 'ROLLBACK' : 'COMMIT');
      if (failed) {
        throw failed.reason;
      }
    },
  };
}

/** A server or a relay: something that signs with its own Ed25519 key. */
export interface Party {
  publicKey: string;
  sign(purpose: Purpose, text: string): Promise<string>;
}

export async function party(): Promise<Party> {
  const pair = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
  return {
    publicKey: b64url(await crypto.subtle.exportKey('raw', pair.publicKey)),
    sign: async (purpose, text) =>
      b64url(await crypto.subtle.sign('Ed25519', pair.privateKey, message(purpose, text))),
  };
}

export const allow = () => ({ limit: vi.fn().mockResolvedValue({ success: true }) });
export const deny = () => ({ limit: vi.fn().mockResolvedValue({ success: false }) });

/** A letter as the mail service was given it. */
export type Letter = Parameters<EmailSender['send']>[0];

export interface Service {
  db: D1Database;
  store: Store;
  env: Env;
  app: ReturnType<typeof createApp>;
  relay: Party;
  /** The letters that were sent. */
  letters: Letter[];
  /** Where Cloudflare says every request comes from, which it does not at first. */
  edge: { cf?: { latitude: string; longitude: string } };
  /** Waits for what the service goes on doing after it answered. */
  settled(): Promise<void>;
  /** Stores a licence and answers its key and its id. */
  grant(plan: PlanId, paidUntil?: number): Promise<{ key: string; id: string }>;
  post(path: string, body: unknown): Promise<Response>;
  /** Signs `payload` as `server` and sends it. */
  ask(server: Party, payload: Record<string, unknown>): Promise<Response>;
  /** Signs a traffic report as the relay and sends it. */
  report(batch: string, usage: Record<string, number>, ts?: number): Promise<Response>;
}

async function granted(db: D1Database, plan: PlanId, paidUntil: number | null) {
  const grant = await newGrant({ plan, paidUntil, note: "a tester's" }, NOW);
  await d1Ledger(db).add(grant);
  return { key: grant.key, id: grant.row.id };
}

type Post = Service['post'];

const nowSecs = () => Math.floor(Date.now() / 1000);

interface Running {
  edge: Service['edge'];
  app: Service['app'];
  env: Env;
  errands: Promise<unknown>[];
}

function poster({ app, env, errands, edge }: Running): Post {
  const context = {
    waitUntil: (errand: Promise<unknown>) => {
      errands.push(errand);
    },
    passThroughOnException: () => {},
    props: {},
  };
  return async (path, body) => {
    const json = JSON.stringify(body);
    const headers = {
      'content-type': 'application/json',
      'content-length': String(new TextEncoder().encode(json).byteLength),
    };
    const request = new Request(`https://${HOST}${path}`, { method: 'POST', headers, body: json });
    return await app.fetch(Object.assign(request, edge), env, context);
  };
}

const asker =
  (post: Post): Service['ask'] =>
  async (server, asked) => {
    const payload = JSON.stringify({ to: HOST, ts: nowSecs(), ...asked });
    const signature = await server.sign('plus', payload);
    return post('/v1/server', { server: server.publicKey, payload, signature });
  };

const reporter =
  (post: Post, relay: Party): Service['report'] =>
  async (batch, usage, ts = nowSecs()) => {
    const lines = Object.entries(usage).map(([lic, bytes]) => ({ lic, bytes }));
    const payload = JSON.stringify({ batch, ts, usage: lines });
    const signature = await relay.sign('usage', payload);
    return post('/v1/relay/usage', { relay: RELAY, payload, signature });
  };

/** A relay as the database keeps it. It is there and may be sold without end, unless said
 *  otherwise. */
export async function addRelay(
  db: D1Database,
  relay: { name: string; key: string; ip: string; openedAt?: number; place?: string },
): Promise<void> {
  const { name, key, ip, openedAt = 0, place = 'de' } = relay;
  await db
    .prepare(
      `INSERT INTO relays (name, address, ip, key, room_tb, opened_at, heard_at, place)
        VALUES (?1, ?2, ?3, ?4, 1000, ?5, ?6, ?7)`,
    )
    .bind(name, `${name}.relay.test:443`, ip, key, openedAt, NOW, place)
    .run();
}

/** Sets how many terabytes a month may be sold on each relay. */
export async function haveRoom(db: D1Database, roomTb: number): Promise<void> {
  await db.prepare('UPDATE relays SET room_tb = ?1').bind(roomTb).run();
}

function settings(db: D1Database, letters: Letter[]): Env {
  return {
    PLUS_DB: db,
    EMAIL: { send: async (letter) => letters.push(letter) },
    PASS_SEED: VECTORS.issuer.seed,
    PUBLIC_URL: `https://${HOST}`,
    SITE_URL: 'https://kroma.tv/plus',
    ORDERS_URL: 'https://billing.stripe.com/p/login/1',
    SELLER: 'operator',
    SOLD_IN: ['CH'],
    RELAY_ZONE: 'relay.test',
    CALLER_LIMIT: allow(),
  };
}

/** The whole service over a fresh database, with the clock at `NOW`. */
export async function service(): Promise<Service> {
  vi.useFakeTimers({ now: NOW * 1000, toFake: ['Date'] });
  const db = database();
  const relay = await party();
  const letters: Letter[] = [];
  const errands: Promise<unknown>[] = [];
  await db.prepare('DELETE FROM relays').run();
  await addRelay(db, { name: RELAY, key: relay.publicKey, ip: RELAY_IP });
  const env = settings(db, letters);
  const app = createApp((bound) => d1Store(bound.PLUS_DB));
  const edge: Service['edge'] = {};
  const post = poster({ app, env, errands, edge });
  return {
    db,
    store: d1Store(db),
    env,
    app,
    relay,
    letters,
    edge,
    settled: async () => {
      await Promise.all(errands);
    },
    grant: (plan, paidUntil) => granted(db, plan, paidUntil ?? null),
    post,
    ask: asker(post),
    report: reporter(post, relay),
  };
}
