import { z } from 'zod';
import type { D1Database } from '../database';
import type { Granted } from '../grant';
import { COLUMNS, type Metered, meteredOf, USED } from '../rows';
import type { Hold } from '../standing';

const Payer = z.object({ subscription: z.string().nullable() });

const Day = z.object({ licence: z.string(), day: z.string(), bytes: z.number() });

/** What the relay carried for one licence on one day. */
export type Day = z.infer<typeof Day>;

const Address = z
  .object({
    licence: z.string(),
    host: z.string(),
    domain: z.string().nullable(),
    strange: z.number(),
    looked_at: z.number().nullable(),
  })
  .transform(({ looked_at: lookedAt, ...rest }) => ({ ...rest, lookedAt }));

/** Where the server of a licence is reached, at the domain its owner attached too, how many of the last looks at it met something
 *  other than KROMA, and when the last one was. */
export type Address = z.infer<typeof Address>;

/** Every licence, as the person who runs the service reads and changes them. */
export interface Ledger {
  /** The licences with what each used since `month`, the ones that used most first. */
  licences: (month: string) => Promise<Metered[]>;
  days: (since: string) => Promise<Day[]>;
  addresses: () => Promise<Address[]>;
  add: (granted: Granted) => Promise<void>;
  /** Slows or blocks a licence, or lets it go again with `null`. */
  hold: (licence: string, hold: Hold | null) => Promise<void>;
  changeKey: (licence: string, keyHash: string) => Promise<void>;
  /** The subscription that pays for a licence, `null` for one that was given. */
  subscriptionOf: (licence: string) => Promise<string | null>;
}

const ADD = `INSERT INTO licences (id, key_hash, plan, paid_until, note, created_at)
  VALUES (?1, ?2, ?3, ?4, ?5, ?6)`;
const HOLD = 'UPDATE licences SET hold = ?2, hold_bps = ?3, hold_reason = ?4 WHERE id = ?1';
const CHANGE_KEY = 'UPDATE licences SET key_hash = ?2 WHERE id = ?1';
const ADDRESSES = `SELECT l.id AS licence, n.host, l.domain, l.strange, l.looked_at
  FROM licences l JOIN names n ON n.server = l.server
  WHERE n.shown IS NOT NULL
    AND n.asked_at = (SELECT MAX(o.asked_at) FROM names o WHERE o.server = n.server)`;

function changes(db: D1Database): Pick<Ledger, 'add' | 'hold' | 'changeKey'> {
  const run = async (sql: string, values: readonly unknown[]) => {
    await db
      .prepare(sql)
      .bind(...values)
      .run();
  };
  return {
    add: ({ row }) =>
      run(ADD, [row.id, row.key_hash, row.plan, row.paid_until, row.note, row.created_at]),
    hold: (licence, hold) => {
      const bps = hold?.kind === 'slowed' ? hold.bps : null;
      return run(HOLD, [licence, hold?.kind ?? null, bps, hold?.reason ?? null]);
    },
    changeKey: (licence, keyHash) => run(CHANGE_KEY, [licence, keyHash]),
  };
}

function readings(db: D1Database): Omit<Ledger, 'add' | 'hold' | 'changeKey'> {
  const all = async (sql: string, ...values: string[]) => {
    const { results } = await db
      .prepare(sql)
      .bind(...values)
      .all();
    return results;
  };
  return {
    async licences(month) {
      const rows = await all(
        `SELECT ${COLUMNS}, ${USED} FROM licences l ORDER BY used DESC, l.created_at`,
        month,
      );
      return rows.map(meteredOf);
    },
    async days(since) {
      const rows = await all('SELECT licence, day, bytes FROM traffic WHERE day >= ?1', since);
      return z.array(Day).parse(rows);
    },
    addresses: async () => z.array(Address).parse(await all(ADDRESSES)),
    async subscriptionOf(licence) {
      const [row] = await all('SELECT subscription FROM licences WHERE id = ?1', licence);
      return row === undefined ? null : Payer.parse(row).subscription;
    },
  };
}

/** The ledger over the service's D1 database. */
export function d1Ledger(db: D1Database): Ledger {
  return { ...changes(db), ...readings(db) };
}
