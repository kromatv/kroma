import type { D1Database } from './database';
import type { Times } from './fleet/places';
import { chosenStore, type ChosenStore } from './names/chosen-store';
import { COLUMNS, type Metered, meteredOf, USED } from './rows';
import type { Report } from './schemas';
import type { Licence } from './standing';

/** A new key for the licence `server` holds, asked for at `askedAt`. */
export interface Rekey {
  server: string;
  keyHash: string;
  askedAt: number;
}

/** The oldest traffic, relay reports, moves and end of a licence or of a name that are still
 *  kept. */
export interface Expiry {
  day: string;
  report: number;
  move: number;
  ended: number;
}

/** How many times a licence may change servers, or names, from `since` on. */
export interface MoveLimit {
  what: 'server' | 'name';
  since: number;
  most: number;
}

export interface Store extends ChosenStore {
  heldBy: (server: string, since: string) => Promise<Metered | null>;
  withKey: (keyHash: string) => Promise<Licence | null>;
  /** Counts a move of the licence, unless it already has as many as `limit` allows. False then. */
  countMove: (licence: string, now: number, limit: MoveLimit) => Promise<boolean>;
  /** Gives the licence to `server`, without the domain that led to the one before. */
  assign: (licence: string, server: string) => Promise<void>;
  /** Notes that the server of the licence was told of the relays in `place`. */
  told: (licence: string, now: number, place: string) => Promise<void>;
  /** Has the relays of the licence be in `place`, or where they serve it best for null. */
  putIn: (licence: string, place: string | null) => Promise<void>;
  /** Notes how long the server of the licence waits for each place. */
  timed: (licence: string, times: Times) => Promise<void>;
  /** False when `server` holds no licence, or already asked at that moment or later. */
  changeKey: (rekey: Rekey) => Promise<boolean>;
  /** `changeKey`, and `server` no longer holds the licence. */
  release: (rekey: Rekey) => Promise<boolean>;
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

const COUNT_MOVE = `INSERT INTO moves (licence, at, what)
  SELECT ?1, ?2, ?5
   WHERE (SELECT COUNT(*) FROM moves WHERE licence = ?1 AND at >= ?3 AND what = ?5) < ?4
  RETURNING licence`;

/** A domain leads to the name its owner chose, or else to the host of one server alone, and each
 *  server has its own distance from every place. */
const ASSIGN = `UPDATE licences SET server = ?2, strange = 0, times = NULL,
    domain = CASE WHEN name IS NOT NULL THEN domain END
  WHERE id = ?1`;

const TOLD = `UPDATE licences SET told_at = ?2, led_to = ?3,
    came_from = CASE WHEN led_to = ?3 THEN came_from ELSE led_to END,
    moved_at = CASE WHEN led_to = ?3 THEN moved_at ELSE ?2 END
  WHERE id = ?1`;

function moveQueries(db: D1Database) {
  return {
    async countMove(licence: string, now: number, { what, since, most }: MoveLimit) {
      const { results } = await db.prepare(COUNT_MOVE).bind(licence, now, since, most, what).all();
      return results.length > 0;
    },
    async assign(licence: string, server: string) {
      await db.prepare(ASSIGN).bind(licence, server).run();
    },
    async told(licence: string, now: number, place: string) {
      await db.prepare(TOLD).bind(licence, now, place).run();
    },
    async putIn(licence: string, place: string | null) {
      await db.prepare('UPDATE licences SET place = ?2 WHERE id = ?1').bind(licence, place).run();
    },
    async timed(licence: string, times: Times) {
      await db
        .prepare('UPDATE licences SET times = ?2 WHERE id = ?1')
        .bind(licence, JSON.stringify(times))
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
        db.prepare('DELETE FROM kept_names WHERE at < ?1').bind(ended),
      ]);
    },
  };
}

/** Every statement this service runs, over its D1 database. */
export function d1Store(db: D1Database): Store {
  return {
    ...licenceQueries(db),
    ...keyQueries(db),
    ...chosenStore(db),
    ...moveQueries(db),
    ...reportQueries(db),
    ...trafficQueries(db),
  };
}
