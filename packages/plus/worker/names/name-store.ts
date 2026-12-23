import { z } from 'zod';
import type { D1Database } from '../database';
import { GRACE_SECS } from '../standing';

/** Every request a day beyond this is refused: a certificate takes one, every other month. */
export const MAX_ASKS = 20;

const Stale = z.object({ host: z.string(), account: z.string(), wanted: z.string().nullable() });
/** A host the zone does not say what it should of. `wanted` is null for nothing at all. */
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

/** Which names to look at: what those of the servers that have a licence `now` start with, for
 *  one server or for `most` of them. */
export interface Look {
  prefix: string;
  now: number;
  server: string | null;
  most: number;
}

export interface NameStore {
  /** False when the server already asked as often as it may that day. */
  ask: (asked: Ask) => Promise<boolean>;
  stale: (look: Look) => Promise<Stale[]>;
  nowShown: (host: string, shown: string | null) => Promise<void>;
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

const STALE = `SELECT * FROM (
  SELECT n.host, n.server, n.account, n.shown,
    CASE WHEN n.asked_at = (SELECT MAX(o.asked_at) FROM names o WHERE o.server = n.server)
          AND EXISTS (SELECT 1 FROM licences l WHERE l.server = n.server
                         AND (n.name IS NULL OR n.name = l.name)
                         AND (l.paid_until IS NULL OR l.paid_until + l.renews * ${GRACE_SECS} > ?2))
      THEN ?1 || n.account END AS wanted
    FROM names n)
  WHERE shown IS NOT wanted`;

/** The statements over `names`. */
export function nameStore(db: D1Database): NameStore {
  return {
    async ask({ server, host, name, account, now, day }) {
      const { results } = await db.prepare(ASK).bind(server, host, name, account, now, day).all();
      return results.length > 0;
    },
    async stale({ prefix, now, server, most }) {
      const statement = server
        ? db.prepare(`${STALE} AND server = ?3`).bind(prefix, now, server)
        : db.prepare(`${STALE} LIMIT ?3`).bind(prefix, now, most);
      const { results } = await statement.all();
      return z.array(Stale).parse(results);
    },
    async nowShown(host, shown) {
      await db.prepare('UPDATE names SET shown = ?2 WHERE host = ?1').bind(host, shown).run();
    },
    async forget(askedBefore) {
      await db
        .prepare('DELETE FROM names WHERE shown IS NULL AND asked_at < ?1')
        .bind(askedBefore)
        .run();
    },
  };
}
