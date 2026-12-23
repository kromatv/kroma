import type { D1Database } from '../database';

/** What licences chose for their servers to be reached by. A name one had stays closed to the
 *  others. */
export interface ChosenStore {
  /** Whether the licence may take `name`, null for none. */
  isFree: (licence: string, name: string | null) => Promise<boolean>;
  /** Gives the licence `name` in place of the one it has, null for none, and takes its domain
   *  away, which leads to the old one. False when another licence has it. */
  rename: (licence: string, name: string | null, now: number) => Promise<boolean>;
  /** Gives the licence `domain`, and takes it from the one that had it. Null for none. */
  attach: (licence: string, domain: string | null) => Promise<void>;
}

const FREE = `NOT EXISTS (SELECT 1 FROM licences o WHERE o.name = ?2 AND o.id <> ?1)
  AND NOT EXISTS (SELECT 1 FROM kept_names k WHERE k.name = ?2 AND k.licence <> ?1)`;

const KEEP = `INSERT INTO kept_names (name, licence, at)
  SELECT name, id, ?2 FROM licences WHERE id = ?1 AND name IS NOT NULL
  ON CONFLICT (name) DO UPDATE SET at = excluded.at`;

/** The statements over the names licences chose. */
export function chosenStore(db: D1Database): ChosenStore {
  const finds = async (sql: string, ...values: unknown[]) => {
    const { results } = await db
      .prepare(sql)
      .bind(...values)
      .all();
    return results.length > 0;
  };
  return {
    isFree: (licence, name) => finds(`SELECT 1 WHERE ${FREE}`, licence, name),
    async rename(licence, name, now) {
      await db.prepare(KEEP).bind(licence, now).run();
      return finds(
        `UPDATE licences SET name = ?2, domain = NULL WHERE id = ?1 AND ${FREE} RETURNING id`,
        licence,
        name,
      );
    },
    async attach(licence, domain) {
      await db.batch([
        db.prepare('UPDATE licences SET domain = NULL WHERE domain = ?1').bind(domain),
        db.prepare('UPDATE licences SET domain = ?2 WHERE id = ?1').bind(licence, domain),
      ]);
    },
  };
}
