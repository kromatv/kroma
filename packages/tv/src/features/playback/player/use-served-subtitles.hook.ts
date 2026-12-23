import type { KromaClient } from '@kromatv/client';
import type { ItemId, SubtitleTrack } from '@kromatv/client/media';
import type { DownloadedSub } from '@kromatv/client/subtitles';
import { useCallback, useEffect, useState } from 'react';

interface Answer<Served> {
  itemId: ItemId;
  served: Served[];
}

const NONE: DownloadedSub[] = [];

const servedFor = <Served>(answer: Answer<Served> | null, itemId: ItemId) =>
  answer?.itemId === itemId ? answer.served : null;

/** The subtitles the server generated for an item. `reload` asks for them again,
 * once a new one is ready. */
export function useGeneratedSubs(
  client: KromaClient,
  itemId: ItemId,
): { generated: DownloadedSub[]; reload: () => void } {
  const [answer, setAnswer] = useState<Answer<DownloadedSub> | null>(null);
  const [round, setRound] = useState(0);

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `round` is the reload trigger: it asks again after a generation completes, though the body does not read it.
  useEffect(() => {
    let cancelled = false;
    client.subtitles
      .downloaded(itemId)
      .then((served) => !cancelled && setAnswer({ itemId, served }))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [client, itemId, round]);

  const reload = useCallback(() => setRound((n) => n + 1), []);
  return { generated: servedFor(answer, itemId) ?? NONE, reload };
}

/** Every track of an item, the subtitle files beside the film included, or null
 * until the server answers: a list response carries only the tracks muxed into the
 * file, and the single-item endpoint alone appends the files. */
export function useCompleteTracks(client: KromaClient, itemId: ItemId): SubtitleTrack[] | null {
  const [answer, setAnswer] = useState<Answer<SubtitleTrack> | null>(null);

  useEffect(() => {
    let cancelled = false;
    client.media
      .item(itemId)
      .then((full) => !cancelled && setAnswer({ itemId, served: full.subtitles }))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [client, itemId]);

  return servedFor(answer, itemId);
}
