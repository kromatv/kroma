import type { ErrorHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { log } from './log';

/** The handler that logs a failure no route expected under `event`, and answers a 500 that says
 *  nothing about it. What a middleware refused keeps the answer it was refused with. */
export function unhandled(event: string): ErrorHandler {
  return (failure, c) => {
    if (failure instanceof HTTPException) {
      return failure.getResponse();
    }
    log(event, { message: String(failure) });
    return c.json({ error: 'internal error' }, 500);
  };
}
