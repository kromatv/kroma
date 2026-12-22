import type { ErrorHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';

/** The handler that logs a failure no route expected under `event`, and answers a 500 that says
 *  nothing about it. What a middleware refused keeps the answer it was refused with. */
export function unhandled(event: string): ErrorHandler {
  return (failure, c) => {
    if (failure instanceof HTTPException) {
      return failure.getResponse();
    }
    console.error(JSON.stringify({ event, message: String(failure) }));
    return c.json({ error: 'internal error' }, 500);
  };
}

const Coded = z.object({ code: z.string() });
const Named = z.object({ name: z.string() });

/** Waits for `errand` and logs under `event` what kind of failure it met, never its message:
 *  what a mail service says of a refusal can name whoever the mail was for. */
export async function quietly(event: string, errand: Promise<unknown>): Promise<void> {
  try {
    await errand;
  } catch (failure) {
    const kind = Coded.safeParse(failure).data?.code ?? Named.safeParse(failure).data?.name;
    console.error(JSON.stringify({ event, kind }));
  }
}
