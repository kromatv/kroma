import { serveFeed } from '../src/serve-feed';
import { watch } from '../src/watch';
import { type D1Database, d1Keeper } from './d1-keeper';

export interface Env {
  STATUS_DB: D1Database;
}

export default {
  fetch: (request: Request, env: Env) => serveFeed(request, d1Keeper(env.STATUS_DB)),
  scheduled: (_event: unknown, env: Env) => watch(d1Keeper(env.STATUS_DB), 'edge'),
};
