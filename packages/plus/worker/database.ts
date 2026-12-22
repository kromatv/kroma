/** One prepared statement of a D1 database. */
export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  run(): Promise<unknown>;
  all(): Promise<{ results: unknown[] }>;
}

/** The part of Cloudflare's D1 binding this Worker uses. */
export interface D1Database {
  prepare(query: string): D1Statement;
  batch(statements: D1Statement[]): Promise<unknown>;
}
