import { z } from 'zod';
import type { D1Database } from '../database';
import { SILENT_SECS, THERE, USED } from './relay-store';

const Made = z.object({
  name: z.string(),
  ip: z.string(),
  opened_at: z.number().nullable(),
  made_at: z.number(),
  leaving_at: z.number().nullable(),
});
/** A relay this service set up itself. */
export type Made = z.infer<typeof Made>;

const Named = z.array(z.object({ name: z.string() }));
const Load = z.tuple([z.object({ bps: z.number().nullable() })]);

/** The statements over the relays this service sets up. */
const books = (db: D1Database) => ({
  async made(): Promise<Made[]> {
    const { results } = await db
      .prepare('SELECT name, ip, opened_at, made_at, leaving_at FROM relays WHERE made_at > 0')
      .all();
    return z.array(Made).parse(results);
  },
  /** Writes a relay down before there is a machine for it. The program it will run seals. */
  async plan({ name, key, roomTb }: { name: string; key: string; roomTb: number }, now: number) {
    await db
      .prepare(
        `INSERT INTO relays (name, address, ip, key, room_tb, made_at, sealed)
          VALUES (?1, '', '', ?2, ?3, ?4, 1)`,
      )
      .bind(name, key, roomTb, now)
      .run();
  },
  async standsAt(name: string, ip: string) {
    await db
      .prepare('UPDATE relays SET ip = ?2, address = ?3 WHERE name = ?1')
      .bind(name, ip, `${ip}:443`)
      .run();
  },
  async leave(name: string, now: number) {
    await db.prepare('UPDATE relays SET leaving_at = ?2 WHERE name = ?1').bind(name, now).run();
  },
});

/** The statements over how the relays do. */
const health = (db: D1Database) => ({
  /** The relays that fell silent since the last time this was asked. */
  async newlySilent(now: number): Promise<string[]> {
    const { results } = await db
      .prepare(
        `WITH ${USED} UPDATE relays SET lost_at = ?1
          WHERE lost_at IS NULL AND heard_at <= ?1 - ${SILENT_SECS} AND name IN (SELECT name FROM used)
          RETURNING name`,
      )
      .bind(now)
      .all();
    return Named.parse(results).map(({ name }) => name);
  },
  /** The bits a second each relay that is there carried of late, on average. */
  async load(now: number): Promise<number> {
    const { results } = await db
      .prepare(`WITH ${THERE} SELECT AVG(bps) AS bps FROM there`)
      .bind(now)
      .all();
    return Load.parse(results)[0].bps ?? 0;
  },
});

/** What the relays are looked after with. */
export const machineStore = (db: D1Database) => ({ ...books(db), ...health(db) });
export type MachineStore = ReturnType<typeof machineStore>;
