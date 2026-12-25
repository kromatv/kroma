import { averageBitrateBps } from '@kromatv/core';
import { useEffect } from 'react';
import { usePlaceLeft } from '#web/features/playback/ahead/use-place-left.hook';
import { useEngineDecision } from '#web/features/playback/engine/use-engine-decision.hook';
import { askAhead } from '#web/features/playback/stream/stream-ahead';
import { type StreamChoice, streamUrls } from '#web/features/playback/stream/stream-urls';
import { useAudioChoice } from '#web/features/playback/stream/use-audio-choice.hook';
import type { MovieView } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';

// Four seconds of anything heavier is a download nobody asked for.
const MOST_BPS = 25_000_000;

/** Asks for the beginning of `item` while its page is read. */
export function useStreamAhead(item: MovieView): void {
  const { client, user } = useAuth();
  const { decision, throughShaka } = useEngineDecision(item);
  const { audioIndex } = useAudioChoice(item);
  const anchor = usePlaceLeft(item, user?.id);
  const wanted = decision.kind !== 'direct' && (averageBitrateBps(item) ?? 0) <= MOST_BPS;

  useEffect(() => {
    if (!wanted || anchor === null) {
      return undefined;
    }
    const choice: StreamChoice = { itemId: item.id, decision, throughShaka, anchor, audioIndex };
    return askAhead(streamUrls(client.media, choice));
  }, [client, wanted, item.id, decision, throughShaka, anchor, audioIndex]);
}
