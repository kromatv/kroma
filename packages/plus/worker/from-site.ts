import { bounded } from '@kromatv/relay-grant';
import { every } from 'hono/combine';
import { cors } from 'hono/cors';
import { atPace } from './caller-pace';

const MAX_BYTES = 1024;

/** The middleware in front of what the site asks on behalf of whoever reads it. No other site
 *  may ask, and nobody may ask too often. */
export const fromSite = every(
  cors({
    origin: (_origin, c) => new URL(c.env.SITE_URL).origin,
    allowMethods: ['POST'],
    allowHeaders: ['content-type'],
  }),
  atPace,
  bounded(MAX_BYTES),
);
