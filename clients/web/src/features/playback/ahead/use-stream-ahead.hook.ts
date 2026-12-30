import { useEffect } from 'react';
import { usePlaceLeft } from '#web/features/playback/ahead/use-place-left.hook';
import { isWorthAsking } from '#web/features/playback/ahead/worth-asking';
import { useEngineDecision } from '#web/features/playback/engine/use-engine-decision.hook';
import { askAhead } from '#web/features/playback/stream/stream-ahead';
import { type StreamChoice, streamUrls } from '#web/features/playback/stream/stream-urls';
import { useAudioChoice } from '#web/features/playback/stream/use-audio-choice.hook';
import type { MovieView } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';

/** Asks for the beginning of `item` while its page is read. */
export function useStreamAhead(item: MovieView): void {
  const { client, user } = useAuth();
  const { audioIndex } = useAudioChoice(item);
  const { decision, throughShaka } = useEngineDecision(item, audioIndex);
  const anchor = usePlaceLeft(item, user?.id);
  const wanted = isWorthAsking(item, decision);

  useEffect(() => {
    if (!wanted || anchor === null) {
      return undefined;
    }
    const choice: StreamChoice = { itemId: item.id, decision, throughShaka, anchor, audioIndex };
    return askAhead(streamUrls(client.media, choice));
  }, [client, wanted, item.id, decision, throughShaka, anchor, audioIndex]);
}
