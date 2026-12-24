import { z } from 'zod';
import type { D1Database } from '../database';

/** A relay that has not reported for this long is not there. */
export const SILENT_SECS = 10 * 60;

const Relay = z.object({ name: z.string(), address: z.string(), key: z.string() });
/** A relay as a server is told of it: where it connects, the key the relay signs with, and
 *  whether the two seal what they say. */
export type Relay = z.infer<typeof Relay> & { sealed?: true };

const Placed = Relay.extend({
  place: z.string(),
  bps: z.number(),
  isThere: z.number().transform(Boolean),
  isSealed: z.number().transform(Boolean),
});
/** A relay in use, where it is, what it carries, whether it is there just now, and whether it
 *  seals what it says to a server. */
export type Placed = z.infer<typeof Placed>;

const Keys = z.array(Relay.pick({ key: true }));
const Ips = z.array(z.object({ ip: z.string() }));
const Rooms = z.tuple([z.object({ room: z.number() })]);

/** The relays in use at `?1`, for a `WITH`. */
export const USED = `used AS (SELECT * FROM relays
    WHERE opened_at IS NOT NULL AND (leaving_at IS NULL OR leaving_at > ?1))`;

/** The relays that are there at `?1`, for a `WITH`: those in use that reported in the last ten
 *  minutes. When none did, the fault is more likely here than in all of them, so it is every one
 *  in use. */
export const THERE = `${USED},
  heard AS (SELECT * FROM used WHERE heard_at > ?1 - ${SILENT_SECS}),
  there AS (SELECT * FROM heard UNION ALL SELECT * FROM used WHERE NOT EXISTS (SELECT 1 FROM heard))`;

const SMOOTH_SECS = 10 * 60;
const SINCE = 'MAX(1, ?2 - COALESCE(heard_at, 0))';
const HEARD = `UPDATE relays SET
    bps = bps + (8.0 * ?3 / ${SINCE} - bps) * MIN(1.0, ${SINCE} / ${SMOOTH_SECS}.0),
    heard_at = ?2, opened_at = COALESCE(opened_at, ?2), lost_at = NULL
  WHERE name = ?1`;

export interface RelayStore {
  /** The relays servers connect to. */
  inUse: (now: number) => Promise<Placed[]>;
  /** The addresses of the relays in use, whether they are there just now or not. */
  ips: (now: number) => Promise<string[]>;
  /** How many terabytes a month may be sold on the relays that are there. */
  roomTb: (now: number) => Promise<number>;
  /** The key the relay signs with, null for one that is not ours. */
  keyOf: (name: string) => Promise<string | null>;
  /** Notes that the relay reported, and the bytes it carried since the last time. The first
   *  time, it opens. */
  heard: (name: string, bytes: number, now: number) => Promise<void>;
}

const IN_USE = `WITH ${THERE} SELECT name, address, key, place, bps, sealed AS isSealed,
    name IN (SELECT name FROM there) AS isThere FROM used ORDER BY name`;

/** The statements over `relays`. */
export function relayStore(db: D1Database): RelayStore {
  return {
    async inUse(now) {
      const { results } = await db.prepare(IN_USE).bind(now).all();
      return z.array(Placed).parse(results);
    },
    async ips(now) {
      const { results } = await db.prepare(`WITH ${USED} SELECT ip FROM used`).bind(now).all();
      return Ips.parse(results).map(({ ip }) => ip);
    },
    async roomTb(now) {
      const { results } = await db
        .prepare(`WITH ${THERE} SELECT TOTAL(room_tb) AS room FROM there`)
        .bind(now)
        .all();
      return Rooms.parse(results)[0].room;
    },
    async keyOf(name) {
      const { results } = await db
        .prepare('SELECT key FROM relays WHERE name = ?1')
        .bind(name)
        .all();
      return Keys.parse(results)[0]?.key ?? null;
    },
    async heard(name, bytes, now) {
      await db.prepare(HEARD).bind(name, now, bytes).run();
    },
  };
}
