import { d1Instances } from './d1-instances';
import { type D1Database, run } from './database';
import type { DailyRow, Store } from './store';

const RECORD = `INSERT INTO daily (day, instances, clients, users, titles) VALUES (?1, ?2, ?3, ?4, ?5)
   ON CONFLICT(day) DO UPDATE SET instances = excluded.instances,
     clients = excluded.clients, users = excluded.users, titles = excluded.titles`;

/** The store the Worker runs on: every SQL statement is here or in `d1-instances`. */
export function d1Store(db: D1Database): Store {
  return {
    ...d1Instances(db),
    async daily() {
      const { results } = await db
        .prepare('SELECT day, instances, clients, users, titles FROM daily ORDER BY day')
        .all<DailyRow>();
      return results;
    },
    record: ({ day, instances, clients, users, titles }) =>
      run(db, RECORD, [day, instances, clients, users, titles]),
  };
}
