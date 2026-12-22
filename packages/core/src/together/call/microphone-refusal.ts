import { z } from 'zod';
import type { MicrophoneRefusal } from './call-media';

const NO_DEVICE = new Set(['NotFoundError', 'OverconstrainedError']);

const Named = z.object({ name: z.string() });

/** Why a microphone did not open, from the error a platform's `getUserMedia`
 * gave: `missing` when it names no device, otherwise `said`, the no that
 * platform says, with where to allow the microphone again. */
export function microphoneRefusal(error: unknown, said: MicrophoneRefusal): MicrophoneRefusal {
  const named = Named.safeParse(error);
  return named.success && NO_DEVICE.has(named.data.name) ? 'missing' : said;
}
