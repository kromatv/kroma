import type { ItemId } from '@kromatv/client/media';
import { GenerationId, type SubCapabilities, type SubtitleId } from '@kromatv/client/subtitles';
import { subtitleRights } from '@kromatv/core';
import {
  type SubtitleGenBundle,
  type SubtitleGenRequest,
  useSubtitleGenerations,
} from '@kromatv/ui';
import { useCallback, useEffect, useState } from 'react';
import { generationRequest } from '#web/features/playback/subtitles/subtitle-tracks';
import type { SubtitleView } from '#web/shared/lib/connection/api';
import { useWebRuntime } from '#web/shared/lib/providers/web-runtime';

export interface SubtitleGenerationOptions {
  itemId: ItemId;
  tracks: readonly SubtitleView[];
  onAccepted: () => void;
  onComplete: (subId: SubtitleId) => void;
}

function useCapabilities(itemId: ItemId): SubCapabilities | null {
  const { client } = useWebRuntime();
  const [caps, setCaps] = useState<SubCapabilities | null>(null);
  useEffect(() => {
    let cancelled = false;
    client.subtitles
      .capabilities(itemId)
      .then((answer) => !cancelled && setCaps(answer))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [client, itemId]);
  return caps;
}

function useStart(
  { itemId, tracks, onAccepted }: Omit<SubtitleGenerationOptions, 'onComplete'>,
  refresh: () => void,
): SubtitleGenBundle['onStart'] {
  const { client } = useWebRuntime();
  return useCallback(
    (asked: SubtitleGenRequest) => {
      const request = generationRequest(asked, tracks);
      if (!request) {
        return;
      }
      void client.subtitles
        .generate(itemId, request)
        .then(() => {
          onAccepted();
          refresh();
        })
        .catch(() => undefined);
    },
    [client, itemId, tracks, onAccepted, refresh],
  );
}

/** The generations running for an item and what starts or cancels one, as the
 * settings panel takes them. A request the server refuses changes nothing. */
export function useSubtitleGeneration(
  options: SubtitleGenerationOptions,
): Omit<SubtitleGenBundle, 'onDelete'> {
  const { itemId, onComplete } = options;
  const { client } = useWebRuntime();
  const caps = useCapabilities(itemId);
  const { generations, cancel, refresh } = useSubtitleGenerations(client, itemId, {
    active: true,
    onComplete,
  });
  const onStart = useStart(options, refresh);
  return {
    ...subtitleRights(caps),
    caps,
    pending: generations.filter((generation) => generation.status !== 'done'),
    onCancel: (id) => cancel(GenerationId.parse(id)),
    onStart,
  };
}
