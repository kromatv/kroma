import { z } from 'zod';

const Coded = z.object({ code: z.string() });
const Named = z.object({ name: z.string() });

/** Leaves one line in a Worker's logs: what failed, under `event`, and how. */
export function logFailure(event: string, failure: unknown): void {
  console.error(JSON.stringify({ event, message: String(failure) }));
}

/** Leaves one line in a Worker's logs with the kind of failure alone, for one whose message can
 *  name a person. */
export function logKind(event: string, failure: unknown): void {
  const kind = Coded.safeParse(failure).data?.code ?? Named.safeParse(failure).data?.name;
  console.error(JSON.stringify({ event, kind }));
}
