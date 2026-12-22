import type { MiddlewareHandler } from 'hono';

const BODILESS = new Set(['GET', 'HEAD']);

function refusal(declared: string | undefined, max: number) {
  const length = Number(declared);
  if (declared === undefined) {
    return { status: 411, error: 'content-length required' } as const;
  }
  if (!Number.isInteger(length) || length < 0 || length > max) {
    return { status: 413, error: 'body too large' } as const;
  }
  return null;
}

/** The middleware that refuses a body over `max` bytes off its declared length, before anything
 *  reads it. A body with no declared length would have to be buffered to be measured, which is
 *  the work a flood wants done, so it is not accepted at all. */
export function bounded(max: number): MiddlewareHandler {
  return async (c, next) => {
    const refused = BODILESS.has(c.req.method)
      ? null
      : refusal(c.req.header('content-length'), max);
    if (refused) {
      await c.req.raw.body?.cancel().catch(() => undefined);
      return c.json({ error: refused.error }, refused.status);
    }
    await next();
    return undefined;
  };
}
