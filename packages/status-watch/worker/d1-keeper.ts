import { Feed } from '../src/feed';
import type { Keeper } from '../src/watch';

interface Statement {
  bind(...values: unknown[]): Statement;
  run(): Promise<unknown>;
  first(column: string): Promise<unknown>;
}

/** The part of Cloudflare's D1 binding this Worker uses. */
export interface D1Database {
  prepare(query: string): Statement;
}

/** The feed as the one row of a D1 table. */
export function d1Keeper(db: D1Database): Keeper {
  return {
    async read() {
      const body = await db.prepare('SELECT body FROM feed WHERE id = 1').first('body');
      return typeof body === 'string' ? Feed.parse(JSON.parse(body)) : null;
    },
    async write(feed) {
      await db
        .prepare(
          'INSERT INTO feed (id, body) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET body = excluded.body',
        )
        .bind(JSON.stringify(feed))
        .run();
    },
  };
}
