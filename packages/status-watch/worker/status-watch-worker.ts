import { askOnce, goRound } from '../src/ask/go-round';
import { serveFeed } from '../src/serve-feed';
import { watch } from '../src/watch';
import { askRelayByFetch } from './ask-relay-by-fetch';
import { type D1Database, d1Keeper } from './d1-keeper';

export interface Env {
  STATUS_DB: D1Database;
}

const look = () => goRound(askOnce, { detour: askRelayByFetch });

export default {
  fetch: (request: Request, env: Env) => serveFeed(request, d1Keeper(env.STATUS_DB)),
  scheduled: (_event: unknown, env: Env) => watch(d1Keeper(env.STATUS_DB), 'edge', look),
};
