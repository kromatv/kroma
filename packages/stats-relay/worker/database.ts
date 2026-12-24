interface D1Result<T> {
  results: T[];
}

/** One prepared statement of a D1 database. */
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  run(): Promise<unknown>;
  all<T>(): Promise<D1Result<T>>;
}

/** The subset of Cloudflare's D1 binding this Worker uses. Declared locally
 * rather than pulled from `@cloudflare/workers-types`, which this repo does not
 * install; same approach as the push relay's rate limiter. */
export interface D1Database {
  prepare(query: string): D1Statement;
  batch(statements: D1Statement[]): Promise<unknown>;
}

export async function run(db: D1Database, sql: string, values: unknown[]): Promise<void> {
  await db
    .prepare(sql)
    .bind(...values)
    .run();
}
