import type { ErrorHandler } from 'hono';

/** The handler that logs a failure no route expected under `event`, and answers a 500 that says
 *  nothing about it. */
export function unhandled(event: string): ErrorHandler {
  return (failure, c) => {
    console.error(JSON.stringify({ event, message: String(failure) }));
    return c.json({ error: 'internal error' }, 500);
  };
}
