// Shared subtitle-generation poll loop, behind each client's player.

import type { KromaClient } from '@kromatv/client';
import type { ItemId } from '@kromatv/client/media';
import type { GenerationId, SubtitleGeneration, SubtitleId } from '@kromatv/client/subtitles';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';

export interface SubtitleGenerationsOptions {
  active?: boolean;
  onComplete: (subId: SubtitleId) => void;
}

export interface SubtitleGenerationsResult {
  generations: SubtitleGeneration[];
  cancel: (genId: GenerationId) => void;
  refresh: () => void;
}

const isLive = ({ status }: SubtitleGeneration) => status !== 'done' && status !== 'error';

const newlyDone = (
  { id, status, subId }: SubtitleGeneration,
  seenDone: ReadonlySet<GenerationId>,
) => (status === 'done' && !seenDone.has(id) ? subId : null);

// Module-level: the try/catch is a construct the React Compiler cannot lower
// inside a hook, and it would skip the whole poll loop over it.
async function pollOnce(at: {
  client: KromaClient;
  itemId: ItemId;
  seenDone: Set<GenerationId>;
  isStopped: () => boolean;
  report: (list: SubtitleGeneration[]) => void;
  complete: (subId: SubtitleId) => void;
  stop: () => void;
}): Promise<void> {
  try {
    const list = await at.client.subtitles.generations(at.itemId);
    if (at.isStopped()) {
      return;
    }
    at.report(list);
    for (const generation of list) {
      const subId = newlyDone(generation, at.seenDone);
      if (subId) {
        at.seenDone.add(generation.id);
        at.complete(subId);
      }
    }
    if (!list.some(isLive)) {
      at.stop();
    }
  } catch {
    /* transient; next tick retries */
  }
}

export function useSubtitleGenerations(
  client: KromaClient,
  itemId: ItemId,
  { active = true, onComplete }: SubtitleGenerationsOptions,
): SubtitleGenerationsResult {
  const [generations, setGenerations] = useState<SubtitleGeneration[]>([]);
  const [nudge, setNudge] = useState(0);
  const fireComplete = useEffectEvent((subId: SubtitleId) => onComplete(subId));
  // The ids already reported done, per item. Reset inside the effect rather
  // than during render: the effect re-runs on an item change anyway, and the
  // set must survive a `nudge` or `active` re-run.
  const seenRef = useRef<{ itemId: ItemId; seen: Set<GenerationId> } | null>(null);

  // oxlint-disable-next-line react-hooks/exhaustive-deps -- `nudge` is a trigger dep, not read in the body; bumping it via refresh() re-arms polling after a new generation is kicked off.
  useEffect(() => {
    if (!active) {
      return undefined;
    }
    let stopped = false;
    let iv: ReturnType<typeof setInterval> | null = null;
    const stop = () => {
      if (iv) {
        clearInterval(iv);
        iv = null;
      }
    };
    if (seenRef.current === null || seenRef.current.itemId !== itemId) {
      seenRef.current = { itemId, seen: new Set() };
    }
    const seenDone = seenRef.current.seen;
    const tick = () =>
      pollOnce({
        client,
        itemId,
        seenDone,
        isStopped: () => stopped,
        report: setGenerations,
        complete: (subId) => fireComplete(subId),
        stop,
      });
    void tick();
    iv = setInterval(() => void tick(), 1500);
    return () => {
      stopped = true;
      stop();
    };
  }, [client, itemId, active, nudge]);

  const cancel = useCallback(
    (genId: GenerationId) => {
      setGenerations((prev) => prev.filter((g) => g.id !== genId));
      void client.subtitles.cancel(itemId, genId).catch(() => undefined);
    },
    [client, itemId],
  );

  const refresh = useCallback(() => setNudge((n) => n + 1), []);

  return { generations, cancel, refresh };
}
