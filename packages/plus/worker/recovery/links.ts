import { b64url } from '@kromatv/relay-grant';
import { z } from 'zod';
import type { D1Database } from '../database';
import { hashOf, newLicenceKey } from '../licence-key';
import { PlanId } from '../plans';
import { GRACE_SECS } from '../standing';

const TOKEN_BYTES = 32;
const LINK_SECS = 60 * 60;
const KEPT_SECS = 15 * 60;
const DAY_SECS = 24 * 60 * 60;
const MAX_LINKS_A_DAY = 3;

/** What a link that makes a new key holds. */
export const Token = z.string().regex(/^[\w-]{43}$/);

const Bought = z.object({ id: z.string(), plan: PlanId });
const Taken = z.object({ licence: z.string() });

/** A licence a buyer holds: its id, which nobody is told, and its plan. */
export type Bought = z.infer<typeof Bought>;

/** The links that make a new key for a licence. Each works once, and for an hour. */
export interface Links {
  /** The licences `customers` bought that still run. */
  boughtBy(customers: readonly string[], now: number): Promise<Bought[]>;
  /** A new link's token for `licence`, `null` when it was given enough of them today. */
  make(licence: string, now: number): Promise<string | null>;
  /** Spends `token` on a new key, which it answers, `null` when it is spent or too old. The moves
   *  made with the old key no longer count, and the server that holds the licence cannot replace
   *  the new key for a quarter of an hour, so the buyer can always take the licence back. */
  spend(token: string, now: number): Promise<string | null>;
  /** Forgets the links of the day before. */
  prune(now: number): Promise<void>;
}

const BOUGHT = `SELECT id, plan FROM licences
  WHERE customer IN (SELECT value FROM json_each(?1)) AND paid_until + renews * ?2 > ?3
  ORDER BY created_at`;

const MAKE = `INSERT INTO recoveries (hash, licence, at)
  SELECT ?1, ?2, ?3
   WHERE (SELECT COUNT(*) FROM recoveries WHERE licence = ?2 AND at > ?4) < ?5
  RETURNING licence`;

const TAKE = 'DELETE FROM recoveries WHERE hash = ?1 AND at > ?2 RETURNING licence';

type Clocked = { db: D1Database; now: number };

async function make({ db, now }: Clocked, licence: string) {
  const token = b64url(crypto.getRandomValues(new Uint8Array(TOKEN_BYTES)));
  const { results } = await db
    .prepare(MAKE)
    .bind(await hashOf(token), licence, now, now - DAY_SECS, MAX_LINKS_A_DAY)
    .all();
  return results.length > 0 ? token : null;
}

async function spend({ db, now }: Clocked, token: string) {
  const taken = db.prepare(TAKE).bind(await hashOf(token), now - LINK_SECS);
  const [link] = Taken.array().parse((await taken.all()).results);
  if (!link) {
    return null;
  }
  const key = newLicenceKey();
  await db.batch([
    db
      .prepare('UPDATE licences SET key_hash = ?2, key_asked = ?3 WHERE id = ?1')
      .bind(link.licence, await hashOf(key), now + KEPT_SECS),
    db.prepare('DELETE FROM recoveries WHERE licence = ?1').bind(link.licence),
    db.prepare("DELETE FROM moves WHERE licence = ?1 AND what = 'server'").bind(link.licence),
  ]);
  return key;
}

/** The links over the service's D1 database, which keeps no more than a hash of each. */
export function d1Links(db: D1Database): Links {
  return {
    make: (licence, now) => make({ db, now }, licence),
    spend: (token, now) => spend({ db, now }, token),
    async boughtBy(customers, now) {
      const asked = db.prepare(BOUGHT).bind(JSON.stringify(customers), GRACE_SECS, now);
      return Bought.array().parse((await asked.all()).results);
    },
    async prune(now) {
      await db
        .prepare('DELETE FROM recoveries WHERE at <= ?1')
        .bind(now - DAY_SECS)
        .run();
    },
  };
}
