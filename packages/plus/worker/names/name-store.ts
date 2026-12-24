import { z } from 'zod';
import type { D1Database } from '../database';
import { THERE } from '../fleet/relay-store';
import { GRACE_SECS } from '../standing';

/** Every request a day beyond this is refused: a certificate takes one, every other month. */
export const MAX_ASKS = 20;

const Stale = z.object({ host: z.string(), account: z.string(), wanted: z.string().nullable() });
/** A host the zone does not say what it should of. `wanted` is the addresses it leads to and then
 *  its account, or null for nothing at all. */
export type Stale = z.infer<typeof Stale>;

/** What a server asks to be certified with, and when. `name` is the one its licence chose, when
 *  `host` is made of it. */
export interface Ask {
  server: string;
  host: string;
  name: string | null;
  account: string;
  day: string;
  now: number;
}

/** Which names to look at: those of one server, or `most` of them. */
export interface Look {
  now: number;
  server: string | null;
  most: number;
}

export interface NameStore {
  /** False when the server already asked as often as it may that day. */
  ask: (asked: Ask) => Promise<boolean>;
  stale: (look: Look) => Promise<Stale[]>;
  nowShown: (host: string, shown: string | null) => Promise<void>;
  /** Whether the zone lets `account`, and no other, have `host` certified. */
  isShown: (host: string, account: string) => Promise<boolean>;
  /** Forgets the names the zone no longer shows and nobody asked for since. */
  forget: (askedBefore: number) => Promise<void>;
}

const SAME = 'server = excluded.server AND day = excluded.day';

const ASK = `INSERT INTO names (server, host, name, account, asked_at, day, asks)
  VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1)
  ON CONFLICT (host) DO UPDATE SET asks = CASE WHEN ${SAME} THEN asks + 1 ELSE 1 END,
    server = excluded.server, name = excluded.name, account = excluded.account,
    asked_at = excluded.asked_at, day = excluded.day
    WHERE NOT (${SAME}) OR asks < ${MAX_ASKS}
  RETURNING host`;

/** A name leads to the relays that are there, in the place its server was last told of. While that
 *  is none of them, it stays as it is. */
const LEADS = `SELECT group_concat(ip, ' ') || ' ' || n.account
  FROM (SELECT ip FROM there WHERE place = l.led_to AND opened_at <= l.told_at ORDER BY ip)`;

const STALE = `WITH ${THERE}
  SELECT * FROM (
    SELECT n.host, n.server, n.account, n.shown,
      CASE WHEN l.id IS NOT NULL THEN COALESCE((${LEADS}), n.shown) END AS wanted
      FROM names n LEFT JOIN licences l ON l.server = n.server
       AND (n.name IS NULL OR n.name = l.name)
       AND (l.paid_until IS NULL OR l.paid_until + l.renews * ${GRACE_SECS} > ?1)
       AND n.asked_at = (SELECT MAX(o.asked_at) FROM names o WHERE o.server = n.server))
  WHERE shown IS NOT wanted`;

function shownQueries(db: D1Database) {
  return {
    async nowShown(host: string, shown: string | null) {
      await db.prepare('UPDATE names SET shown = ?2 WHERE host = ?1').bind(host, shown).run();
    },
    async isShown(host: string, account: string) {
      const { results } = await db
        .prepare(
          "SELECT 1 FROM names WHERE host = ?1 AND substr(shown, -length(?2) - 1) = ' ' || ?2",
        )
        .bind(host, account)
        .all();
      return results.length > 0;
    },
    async forget(askedBefore: number) {
      await db
        .prepare('DELETE FROM names WHERE shown IS NULL AND asked_at < ?1')
        .bind(askedBefore)
        .run();
    },
  };
}

/** The statements over `names`. */
export function nameStore(db: D1Database): NameStore {
  return {
    async ask({ server, host, name, account, now, day }) {
      const { results } = await db.prepare(ASK).bind(server, host, name, account, now, day).all();
      return results.length > 0;
    },
    async stale({ now, server, most }) {
      const statement = server
        ? db.prepare(`${STALE} AND server = ?2`).bind(now, server)
        : db.prepare(`${STALE} LIMIT ?2`).bind(now, most);
      const { results } = await statement.all();
      return z.array(Stale).parse(results);
    },
    ...shownQueries(db),
  };
}
