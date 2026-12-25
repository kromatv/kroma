import type { KromaClient } from '@kromatv/client';
import type { Chapter, ItemId } from '@kromatv/client/media';
import { whenAnswered } from '@kromatv/core/react';
import { useEffect, useState } from 'react';

const NONE: Chapter[] = [];

/** The chapters of the file a title plays, for `<Player.Transport chapters>`.
 *  Empty until they arrive, and for good when the server cannot say. */
export function useChapters(client: KromaClient, id: ItemId): Chapter[] {
  const [loaded, setLoaded] = useState<{ id: ItemId; chapters: Chapter[] } | null>(null);
  useEffect(
    () => whenAnswered(client.media.chapters(id), (chapters) => setLoaded({ id, chapters })),
    [client, id],
  );
  return loaded?.id === id ? loaded.chapters : NONE;
}
