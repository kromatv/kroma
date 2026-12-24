import { readBeginning } from '@kromatv/core';
import type { ReadMaster } from '#web/features/playback/engine/read-master';

/** Where a stream is asked for: the beginning of the film with its playlist, for
 * a player that can take it, and the master alone. */
export interface StreamUrls {
  beginning: string | null;
  master: string;
}

export interface StreamAnswer {
  response: Response;
  /** What the engine plays from, read once: `null` where it has to ask itself. */
  read: () => Promise<ReadMaster | null>;
}

const NOT_FOUND = 404;

/** Asks for the beginning of the film, and for the master where the server is too
 * old to know of one. */
export async function askStream(
  { beginning, master }: StreamUrls,
  signal: AbortSignal,
): Promise<StreamAnswer> {
  if (beginning) {
    const response = await fetch(beginning, { signal });
    if (response.status !== NOT_FOUND) {
      return { response, read: async () => (response.ok ? readBeginning(response) : null) };
    }
  }
  const response = await fetch(master, { signal });
  return {
    response,
    read: async () => (response.ok ? { from: response.url, text: await response.text() } : null),
  };
}
