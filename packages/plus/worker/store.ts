import { z } from 'zod';
import type { D1Database } from './database';
import { PlanId } from './plans';
import type { Report } from './schemas';
import { type Hold, type Licence, SLOW_BPS } from './standing';

/** A licence and what the relay carried for it since a given day. */
export interface Metered {
  licence: Licence;
  usedBytes: number;
}

/** A new key for the licence `server` holds, asked for at `askedAt`. */
export interface Rekey {
  server: string;
  keyHash: string;
  askedAt: number;
}

export interface Store {
  heldBy: (server: string, since: string) => Promise<Metered | null>;
  withKey: (keyHash: string) => Promise<Licence | null>;
  assign: (licence: string, server: string, now: number) => Promise<void>;
  movesSince: (licence: string, since: number) => Promise<number>;
  /** False when `server` holds no licence, or already asked at that moment or later. */
  changeKey: (rekey: Rekey) => Promise<boolean>;
  /** `changeKey`, and `server` no longer holds the licence. */
  release: (rekey: Rekey) => Promise<boolean>;
  count: (licence: string, accounts: number, overSince: number | null) => Promise<void>;
  /** Adds a relay's report to `day`, once however often it is sent. */
  add: (relay: string, report: Report, stamp: { day: string; now: number }) => Promise<void>;
  metered: (licences: readonly string[], since: string) => Promise<Metered[]>;
  /** Forgets what is older than each of these. */
  prune: (before: { day: string; report: number; move: number }) => Promise<void>;
}

const Row = z.object({
  id: z.string(),
  plan: PlanId,
  paid_until: z.number().nullable(),
  server: z.string().nullable(),
  accounts: z.number().nullable(),
  over_since: z.number().nullable(),
  hold: z.enum(['slowed', 'blocked']).nullable(),
  hold_bps: z.number().nullable(),
  hold_reason: z.string().nullable(),
  note: z.string().nullable(),
  created_at: z.number(),
  used: z.number().default(0),
});
type Row = z.infer<typeof Row>;

const COLUMNS =
  'l.id, l.plan, l.paid_until, l.server, l.accounts, l.over_since, l.hold, l.hold_bps, l.hold_reason, l.note, l.created_at';
const USED =
  '(SELECT COALESCE(SUM(t.bytes), 0) FROM traffic t WHERE t.licence = l.id AND t.day >= ?2) AS used';

function holdOf({ hold, hold_bps, hold_reason }: Row): Hold | null {
  const reason = hold_reason ?? '';
  if (hold === 'slowed') {
    return { kind: 'slowed', bps: hold_bps ?? SLOW_BPS, reason };
  }
  return hold && { kind: 'blocked', reason };
}

function meteredOf(raw: unknown): Metered {
  const row = Row.parse(raw);
  return {
    usedBytes: row.used,
    licence: {
      id: row.id,
      plan: row.plan,
      paidUntil: row.paid_until,
      server: row.server,
      accounts: row.accounts,
      overSince: row.over_since,
      hold: holdOf(row),
      note: row.note,
      createdAt: row.created_at,
    },
  };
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
      first(`SELECT ${COLUMNS}, ${USED} FROM licences l WHERE l.server = ?1`, server, since),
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

function moveQueries(db: D1Database) {
  return {
    async assign(licence: string, server: string, now: number) {
      await db.batch([
        db
          .prepare(
            `UPDATE licences SET server = ?2, accounts = NULL, over_since = NULL, key_asked = NULL
              WHERE id = ?1`,
          )
          .bind(licence, server),
        db.prepare('INSERT INTO moves (licence, at) VALUES (?1, ?2)').bind(licence, now),
      ]);
    },
    async movesSince(licence: string, since: number) {
      const { results } = await db
        .prepare('SELECT at FROM moves WHERE licence = ?1 AND at >= ?2')
        .bind(licence, since)
        .all();
      return results.length;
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
            WHERE l.id IN (SELECT value FROM json_each(?1))`,
        )
        .bind(JSON.stringify(licences), since)
        .all();
      return results.map(meteredOf);
    },
    async prune({ day, report, move }: { day: string; report: number; move: number }) {
      await db.batch([
        db.prepare('DELETE FROM traffic WHERE day < ?1').bind(day),
        db.prepare('DELETE FROM batches WHERE at < ?1').bind(report),
        db.prepare('DELETE FROM moves WHERE at < ?1').bind(move),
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
