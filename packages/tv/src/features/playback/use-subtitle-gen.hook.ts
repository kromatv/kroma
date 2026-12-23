import type { KromaClient } from '@kromatv/client';
import type { ItemId } from '@kromatv/client/media';
import { GenerationId, type SubCapabilities, SubtitleId } from '@kromatv/client/subtitles';
import { subtitleRights } from '@kromatv/core';
import {
  type SubtitleGenBundle,
  type SubtitleGenRequest,
  useSubtitleGenerations,
} from '@kromatv/ui';
import { useCallback, useEffect, useState } from 'react';
import type { SubtitleSelection } from '#tv/features/playback/player/use-subtitle-selection.hook';
import { generationOf } from '#tv/features/playback/subtitle-generation';

function useSubtitleCapabilities(client: KromaClient, itemId: ItemId): SubCapabilities | null {
  const [caps, setCaps] = useState<SubCapabilities | null>(null);
  useEffect(() => {
    let live = true;
    client.subtitles
      .capabilities(itemId)
      .then((read) => live && setCaps(read))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [client, itemId]);
  return caps;
}

interface GenerationActions extends Pick<SubtitleSelection, 'rendered' | 'reload'> {
  client: KromaClient;
  itemId: ItemId;
  refresh: () => void;
}

function useGenerationActions({ client, itemId, rendered, reload, refresh }: GenerationActions) {
  const onDelete = useCallback(
    (subId: string) => {
      client.subtitles
        .delete(itemId, SubtitleId.parse(subId))
        .then(reload)
        .catch(() => undefined);
    },
    [client, itemId, reload],
  );

  const onStart = useCallback(
    (asked: SubtitleGenRequest) => {
      const request = generationOf(asked, rendered);
      if (!request) {
        return;
      }
      client.subtitles
        .generate(itemId, request)
        .then(() => {
          refresh();
          reload();
        })
        .catch(() => undefined);
    },
    [client, itemId, rendered, refresh, reload],
  );

  return { onDelete, onStart };
}

/** What the player's settings need to make subtitles for a title, follow the
 * ones being made and delete one. `selection` is read again after each. */
export function useSubtitleGen(
  client: KromaClient,
  itemId: ItemId,
  { rendered, reload }: SubtitleSelection,
): SubtitleGenBundle {
  const caps = useSubtitleCapabilities(client, itemId);
  const { generations, cancel, refresh } = useSubtitleGenerations(client, itemId, {
    active: true,
    onComplete: reload,
  });
  const actions = useGenerationActions({ client, itemId, rendered, reload, refresh });
  return {
    ...subtitleRights(caps),
    ...actions,
    caps,
    pending: generations.filter(({ status }) => status !== 'done'),
    onCancel: (id) => cancel(GenerationId.parse(id)),
  };
}
