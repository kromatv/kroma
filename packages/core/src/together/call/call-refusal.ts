import { z } from 'zod';
import type { CallRefusal } from './call-media';

const NO_DEVICE = new Set(['NotFoundError', 'OverconstrainedError']);
const TAKEN = new Set(['NotReadableError', 'AbortError']);

const Named = z.object({ name: z.string() });

/** Why a microphone or a camera did not open, from the error a platform's
 * `getUserMedia` gave: `missing` when it names no device, `busy` when another
 * app holds it, otherwise `said`, the no that platform says, with where to
 * allow it again. */
export function callRefusal(error: unknown, said: CallRefusal): CallRefusal {
  const name = Named.safeParse(error).data?.name ?? '';
  if (NO_DEVICE.has(name)) {
    return 'missing';
  }
  return TAKEN.has(name) ? 'busy' : said;
}
