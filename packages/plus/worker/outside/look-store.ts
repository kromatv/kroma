import { z } from 'zod';
import type { D1Database } from '../database';
import type { Found } from './look';

const Address = z.object({
  licence: z.string(),
  host: z.string(),
  domain: z.string().nullable(),
});
/** Where the server of a licence is reached: its host, and the domain its owner attached. */
export type Address = z.infer<typeof Address>;

const Counted = z.tuple([z.object({ strange: z.number() })]);

export interface Seen {
  licence: string;
  found: Found;
  now: number;
}

export interface LookStore {
  /** The addresses nobody looked at since `before`, `most` of them, the longest ago first. */
  due: (before: number, most: number) => Promise<Address[]>;
  /** Writes down a look, and answers how many in a row met something other than KROMA. */
  saw: (seen: Seen) => Promise<number>;
  /** Blocks a licence, and starts its count again for the day it is let go. */
  stop: (licence: string, reason: string) => Promise<void>;
}

const DUE = `SELECT l.id AS licence, n.host, l.domain FROM licences l JOIN names n ON n.server = l.server
  WHERE n.shown IS NOT NULL AND l.hold IS NOT 'blocked'
    AND (l.looked_at IS NULL OR l.looked_at < ?1)
    AND n.asked_at = (SELECT MAX(o.asked_at) FROM names o WHERE o.server = n.server)
  ORDER BY l.looked_at LIMIT ?2`;

const SAW = `UPDATE licences SET looked_at = ?3,
    strange = CASE ?2 WHEN 'kroma' THEN 0 WHEN 'other' THEN strange + 1 ELSE strange END
  WHERE id = ?1 RETURNING strange`;

const STOP = `UPDATE licences SET hold = 'blocked', hold_bps = NULL, hold_reason = ?2, strange = 0
  WHERE id = ?1`;

/** The statements the looks from outside run. */
export function lookStore(db: D1Database): LookStore {
  return {
    async due(before, most) {
      const { results } = await db.prepare(DUE).bind(before, most).all();
      return z.array(Address).parse(results);
    },
    async saw({ licence, found, now }) {
      const { results } = await db.prepare(SAW).bind(licence, found, now).all();
      const [{ strange }] = Counted.parse(results);
      return strange;
    },
    async stop(licence, reason) {
      await db.prepare(STOP).bind(licence, reason).run();
    },
  };
}
