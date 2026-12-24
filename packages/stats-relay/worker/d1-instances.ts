import { type D1Database, run } from './database';
import type { Store } from './store';
import { boundValues, type StoredRow, toRow } from './stored-row';

const UPSERT = `INSERT INTO instances
  (id, first_seen, last_seen, version, commit_hash, target, install, country,
   clients_tv, clients_mobile, clients_desktop, locales, modules,
   users, titles, build, flagged)
  VALUES (?1, ?2, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13, ?14, ?15, 0)
  ON CONFLICT(id) DO UPDATE SET
    last_seen = excluded.last_seen,
    version = excluded.version,
    commit_hash = excluded.commit_hash,
    target = excluded.target,
    install = excluded.install,
    country = COALESCE(excluded.country, country),
    clients_tv = excluded.clients_tv,
    clients_mobile = excluded.clients_mobile,
    clients_desktop = excluded.clients_desktop,
    locales = excluded.locales,
    modules = excluded.modules,
    users = excluded.users,
    titles = excluded.titles,
    build = excluded.build`;

const ALL = `SELECT id, first_seen, last_seen, version, target, install, country,
        clients_tv, clients_mobile, clients_desktop, locales, modules,
        users, titles, build, flagged
   FROM instances`;

/** The half of the store that keeps one row per install. */
export function d1Instances(db: D1Database): Omit<Store, 'daily' | 'record'> {
  const flagging = (id: string) =>
    db.prepare('UPDATE instances SET flagged = 1 WHERE id = ?1').bind(id);
  return {
    upsert: (ping, country, now) => run(db, UPSERT, boundValues(ping, country, now)),
    async has(id) {
      const { results } = await db
        .prepare('SELECT id FROM instances WHERE id = ?1')
        .bind(id)
        .all<{ id: string }>();
      return results.length > 0;
    },
    async all() {
      const { results } = await db.prepare(ALL).all<StoredRow>();
      return results.map(toRow);
    },
    async flag(ids) {
      if (ids.length > 0) {
        await db.batch(ids.map(flagging));
      }
    },
    prune: (before) => run(db, 'DELETE FROM instances WHERE last_seen < ?1', [before]),
    forget: (id) => run(db, 'DELETE FROM instances WHERE id = ?1', [id]),
  };
}
