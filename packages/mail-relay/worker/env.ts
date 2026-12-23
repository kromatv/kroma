import { networkOf, type RateLimit } from '@kromatv/relay-grant';
import type { Context } from 'hono';
import { Marks } from './activation';
import type { EmailSender } from './deliver';
import type { Counters } from './limits';

export interface Env {
  GRANT_SECRET: string;
  LIMIT_SECRET: string;
  FROM_ADDRESS: string;
  FROM_NAME: string;
  PUBLIC_URL: string;
  EMAIL?: EmailSender;
  COUNTERS: Counters;
  ENROL_IP: RateLimit;
  SEND_IP: RateLimit;
  SEND_ADDR: RateLimit;
}

export type Call = Context<{ Bindings: Env }>;

export const nowSecs = () => Math.floor(Date.now() / 1000);

export const marksOf = (env: Env) => new Marks(env.COUNTERS, env.LIMIT_SECRET);

/** The network a call came from, which is what a limit on callers counts. */
export const callerOf = (c: Call) => networkOf(c.req.header('cf-connecting-ip') ?? 'unknown');
