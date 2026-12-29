import type { KromaClient } from '@kromatv/client';
import type { MediaCard } from '@kromatv/client/media';
import { resumeSeconds } from '@kromatv/core';

/** Where the viewer left a title, in seconds, 0 for its beginning. Null when nobody is signed in,
 * and when the server has not said within `waitsMs`. */
export async function whereLeft(
  client: KromaClient,
  { id, durationMs }: Pick<MediaCard, 'id' | 'durationMs'>,
  waitsMs: number,
): Promise<number | null> {
  if (!client.hasAuth) {
    return null;
  }
  const said = client.playback.itemProgress(id).then(
    (progress) => resumeSeconds(progress, durationMs),
    () => null,
  );
  return Promise.race([said, new Promise<null>((settle) => setTimeout(settle, waitsMs, null))]);
}
