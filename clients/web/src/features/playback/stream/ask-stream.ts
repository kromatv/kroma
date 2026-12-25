import { readBeginning } from '@kromatv/core';
import type { ReadMaster } from '#web/features/playback/engine/read-master';
import { takeAhead } from '#web/features/playback/stream/stream-ahead';
import type { StreamUrls } from '#web/features/playback/stream/stream-urls';
import { fetchApart } from '#web/shared/lib/connection/apart';

export interface StreamAnswer {
  response: Response;
  /** What the engine plays from, read once: `null` where it has to ask itself. */
  read: () => Promise<ReadMaster | null>;
}

const NOT_FOUND = 404;

/** Asks for the beginning of the film, unless it was already asked for ahead,
 * and for the master where the server is too old to know of one. */
export async function askStream(
  { beginning, master }: Pick<StreamUrls, 'beginning' | 'master'>,
  signal: AbortSignal,
): Promise<StreamAnswer> {
  if (beginning) {
    const ahead = await takeAhead(beginning, signal);
    if (ahead) {
      return { response: ahead.response, read: () => Promise.resolve(ahead.film) };
    }
    const response = await fetchApart(beginning, { signal });
    if (response.status !== NOT_FOUND) {
      return {
        response,
        read: () => (response.ok ? readBeginning(response) : Promise.resolve(null)),
      };
    }
  }
  const response = await fetchApart(master, { signal });
  return {
    response,
    read: async () => (response.ok ? { from: response.url, text: await response.text() } : null),
  };
}
