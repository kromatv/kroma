import { zValidator } from '@hono/zod-validator';
import type { ZodType } from 'zod';
import { firstIssue } from './first-issue';

/** The middleware that parses a JSON body with `schema`, refusing one that does not match with a
 *  400 naming the first bad field. */
export function jsonBody<T extends ZodType>(schema: T) {
  return zValidator('json', schema, (result, c) => {
    if (!result.success) {
      return c.json({ error: firstIssue(result.error) }, 400);
    }
    return undefined;
  });
}
