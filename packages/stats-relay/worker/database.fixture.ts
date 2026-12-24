import { readdirSync, readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import type { D1Database, D1Statement } from './database';

const MIGRATIONS = new URL('migrations/', import.meta.url);
const Bound = z.array(z.union([z.string(), z.number(), z.null()]));

/** The collector's own schema and statements over a real SQLite, shaped like D1. */
export function database(): { db: D1Database; sqlite: DatabaseSync } {
  const sqlite = new DatabaseSync(':memory:');
  for (const name of readdirSync(MIGRATIONS).sort((a, b) => a.localeCompare(b))) {
    sqlite.exec(readFileSync(new URL(name, MIGRATIONS), 'utf8'));
  }
  const statement = (sql: string, values: unknown[]): D1Statement => ({
    bind: (...bound) => statement(sql, bound),
    run: () => Promise.resolve(sqlite.prepare(sql).run(...Bound.parse(values))),
    all: () =>
      new Response(
        JSON.stringify({ results: sqlite.prepare(sql).all(...Bound.parse(values)) }),
      ).json(),
  });
  return {
    sqlite,
    db: {
      prepare: (sql) => statement(sql, []),
      batch: (statements) => Promise.all(statements.map((each) => each.run())),
    },
  };
}
