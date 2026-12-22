import type { MiddlewareHandler } from 'hono';
import { log } from '../log';
import { type AccessSettings, configFrom } from './config';
import { type Verdict, verify } from './verify';

const PRIVATE_HEADERS = {
  'cache-control': 'no-store, private',
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'referrer-policy': 'no-referrer',
  vary: 'Cf-Access-Jwt-Assertion, Cookie',
};

function assertion(headers: Headers): string | undefined {
  const cookie = headers.get('cookie') ?? '';
  return (
    headers.get('cf-access-jwt-assertion') ?? /(?:^|;\s*)CF_Authorization=([^;]+)/.exec(cookie)?.[1]
  );
}

async function verdictOn(headers: Headers, settings: AccessSettings): Promise<Verdict> {
  const config = configFrom(settings);
  if (!config) {
    return { ok: false, status: 503, reason: 'no administrator is configured' };
  }
  const token = assertion(headers);
  return token
    ? verify(token, config, { nowMs: Date.now(), fetcher: fetch })
    : { ok: false, status: 401, reason: 'no access assertion' };
}

/**
 * The middleware that lets only the administrators in `ADMIN_EMAILS` through, by the assertion
 * Cloudflare Access signs. An Access policy protects a hostname, and a Worker also answers on
 * others, so the assertion is checked here and not taken for granted. It comes as a header on a
 * service call and as a cookie in a browser. The route reads who it is from `administrator`, and
 * a refusal is logged under `event`.
 */
export function administrators(
  event: string,
): MiddlewareHandler<{ Bindings: AccessSettings; Variables: { administrator: string } }> {
  return async (c, next) => {
    const verdict = await verdictOn(c.req.raw.headers, c.env);
    if (!verdict.ok) {
      log(event, { reason: verdict.reason });
      return c.json({ error: verdict.reason }, verdict.status, PRIVATE_HEADERS);
    }
    c.set('administrator', verdict.email);
    await next();
    for (const [name, value] of Object.entries(PRIVATE_HEADERS)) {
      c.header(name, value);
    }
    return undefined;
  };
}
