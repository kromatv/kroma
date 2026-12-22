import type { D1Database } from './database';
import { COLUMNS, type Metered, meteredOf, USED } from './rows';
import type { Report } from './schemas';
import type { Licence } from './standing';

/** A new key for the licence `server` holds, asked for at `askedAt`. */
export interface Rekey {
  server: string;
  keyHash: string;
  askedAt: number;
}

/** The oldest traffic, relay reports, moves and end of a licence that are still kept. */
export interface Expiry {
  day: string;
  report: number;
  move: number;
  ended: number;
}

/** How many times a licence may change servers from `since` on. */
export interface MoveLimit {
  since: number;
  most: number;
}

export interface Store {
  heldBy: (server: string, since: string) => Promise<Metered | null>;
  withKey: (keyHash: string) => Promise<Licence | null>;
  /** Counts a move of the licence, unless it already has as many as `limit` allows. False then. */
  countMove: (licence: string, now: number, limit: MoveLimit) => Promise<boolean>;
  assign: (licence: string, server: string) => Promise<void>;
  /** False when `server` holds no licence, or already asked at that moment or later. */
  changeKey: (rekey: Rekey) => Promise<boolean>;
  /** `changeKey`, and `server` no longer holds the licence. */
  release: (rekey: Rekey) => Promise<boolean>;
  count: (licence: string, accounts: number, overSince: number | null) => Promise<void>;
  /** Adds a relay's report to `day`, once however often it is sent. */
  add: (relay: string, report: Report, stamp: { day: string; now: number }) => Promise<void>;
  metered: (licences: readonly string[], since: string) => Promise<Metered[]>;
  /** Forgets what is older than each of these. */
  prune: (before: Expiry) => Promise<void>;
}

function licenceQueries(db: D1Database) {
  const first = async (sql: string, ...values: unknown[]) => {
    const { results } = await db
      .prepare(sql)
      .bind(...values)
      .all();
    return results.length > 0 ? meteredOf(results[0]) : null;
  };
  return {
    heldBy: (server: string, since: string) =>
      first(`SELECT ${COLUMNS}, ${USED} FROM licences l WHERE l.server = ?2`, since, server),
    withKey: async (keyHash: string) =>
      (await first(`SELECT ${COLUMNS} FROM licences l WHERE l.key_hash = ?1`, keyHash))?.licence ??
      null,
    async count(licence: string, accounts: number, overSince: number | null) {
      await db
        .prepare('UPDATE licences SET accounts = ?2, over_since = ?3 WHERE id = ?1')
        .bind(licence, accounts, overSince)
        .run();
    },
  };
}

const REKEYED = 'WHERE server = ?1 AND (key_asked IS NULL OR key_asked < ?3) RETURNING id';

function keyQueries(db: D1Database) {
  const rekey = async (sql: string, { server, keyHash, askedAt }: Rekey) => {
    const { results } = await db.prepare(sql).bind(server, keyHash, askedAt).all();
    return results.length > 0;
  };
  return {
    changeKey: (asked: Rekey) =>
      rekey(`UPDATE licences SET key_hash = ?2, key_asked = ?3 ${REKEYED}`, asked),
    release: (asked: Rekey) =>
      rekey(`UPDATE licences SET key_hash = ?2, key_asked = ?3, server = NULL ${REKEYED}`, asked),
  };
}

const COUNT_MOVE = `INSERT INTO moves (licence, at)
  SELECT ?1, ?2
   WHERE (SELECT COUNT(*) FROM moves WHERE licence = ?1 AND at >= ?3) < ?4
  RETURNING licence`;

function moveQueries(db: D1Database) {
  return {
    async countMove(licence: string, now: number, { since, most }: MoveLimit) {
      const { results } = await db.prepare(COUNT_MOVE).bind(licence, now, since, most).all();
      return results.length > 0;
    },
    async assign(licence: string, server: string) {
      await db
        .prepare('UPDATE licences SET server = ?2, accounts = NULL WHERE id = ?1')
        .bind(licence, server)
        .run();
    },
  };
}

const ADD_TRAFFIC = `INSERT INTO traffic (licence, day, bytes)
  SELECT l.id, ?2, SUM(json_extract(used.value, '$.bytes'))
    FROM json_each(?1) used JOIN licences l ON l.id = json_extract(used.value, '$.lic')
   WHERE true GROUP BY l.id
  ON CONFLICT (licence, day) DO UPDATE SET bytes = bytes + excluded.bytes`;

function reportQueries(db: D1Database) {
  const isCounted = async (relay: string, batch: string) => {
    const { results } = await db
      .prepare('SELECT at FROM batches WHERE relay = ?1 AND batch = ?2')
      .bind(relay, batch)
      .all();
    return results.length > 0;
  };
  return {
    async add(relay: string, report: Report, { day, now }: { day: string; now: number }) {
      if (await isCounted(relay, report.batch)) {
        return;
      }
      await db.batch([
        db
          .prepare('INSERT INTO batches (relay, batch, at) VALUES (?1, ?2, ?3)')
          .bind(relay, report.batch, now),
        db.prepare(ADD_TRAFFIC).bind(JSON.stringify(report.usage), day),
      ]);
    },
  };
}

function trafficQueries(db: D1Database) {
  return {
    async metered(licences: readonly string[], since: string) {
      const { results } = await db
        .prepare(
          `SELECT ${COLUMNS}, ${USED} FROM licences l
            WHERE l.id IN (SELECT value FROM json_each(?2))`,
        )
        .bind(since, JSON.stringify(licences))
        .all();
      return results.map(meteredOf);
    },
    async prune({ day, report, move, ended }: Expiry) {
      await db.batch([
        db.prepare('DELETE FROM traffic WHERE day < ?1').bind(day),
        db.prepare('DELETE FROM batches WHERE at < ?1').bind(report),
        db.prepare('DELETE FROM moves WHERE at < ?1').bind(move),
        db.prepare('DELETE FROM licences WHERE paid_until < ?1').bind(ended),
      ]);
    },
  };
}

/** Every statement this service runs, over its D1 database. */
export function d1Store(db: D1Database): Store {
  return {
    ...licenceQueries(db),
    ...keyQueries(db),
    ...moveQueries(db),
    ...reportQueries(db),
    ...trafficQueries(db),
  };
}
