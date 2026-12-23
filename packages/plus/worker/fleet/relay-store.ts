import { z } from 'zod';
import type { D1Database } from '../database';

const SILENT_SECS = 10 * 60;

const Relay = z.object({ name: z.string(), address: z.string(), key: z.string() });
/** A relay as a server is told of it: where it connects, and the key the relay signs with. */
export type Relay = z.infer<typeof Relay>;

const Rooms = z.tuple([z.object({ room: z.number() })]);

const USED = `used AS (SELECT * FROM relays
    WHERE opened_at IS NOT NULL AND (leaving_at IS NULL OR leaving_at > ?1))`;

/** The relays that are there at `?1`, for a `WITH`: those in use that reported in the last ten
 *  minutes. When none did, the fault is more likely here than in all of them, so it is every one
 *  in use. */
export const THERE = `${USED},
  heard AS (SELECT * FROM used WHERE heard_at > ?1 - ${SILENT_SECS}),
  there AS (SELECT * FROM heard UNION ALL SELECT * FROM used WHERE NOT EXISTS (SELECT 1 FROM heard))`;

export interface RelayStore {
  /** The relays servers connect to, whether they are there just now or not. */
  inUse: (now: number) => Promise<Relay[]>;
  /** How many terabytes a month may be sold on the relays that are there. */
  roomTb: (now: number) => Promise<number>;
  /** The key the relay signs with, null for one that is not ours. */
  keyOf: (name: string) => Promise<string | null>;
  /** Notes that the relay reported. The first time, it opens. */
  heard: (name: string, now: number) => Promise<void>;
}

async function relaysOf(db: D1Database, query: string, bound: string | number): Promise<Relay[]> {
  const { results } = await db.prepare(query).bind(bound).all();
  return z.array(Relay).parse(results);
}

/** The statements over `relays`. */
export function relayStore(db: D1Database): RelayStore {
  return {
    inUse: (now) =>
      relaysOf(db, `WITH ${USED} SELECT name, address, key FROM used ORDER BY name`, now),
    async roomTb(now) {
      const { results } = await db
        .prepare(`WITH ${THERE} SELECT TOTAL(room_tb) AS room FROM there`)
        .bind(now)
        .all();
      return Rooms.parse(results)[0].room;
    },
    async keyOf(name) {
      const known = await relaysOf(
        db,
        'SELECT name, address, key FROM relays WHERE name = ?1',
        name,
      );
      return known[0]?.key ?? null;
    },
    async heard(name, now) {
      await db
        .prepare(
          `UPDATE relays SET heard_at = ?2, opened_at = COALESCE(opened_at, ?2) WHERE name = ?1`,
        )
        .bind(name, now)
        .run();
    },
  };
}
