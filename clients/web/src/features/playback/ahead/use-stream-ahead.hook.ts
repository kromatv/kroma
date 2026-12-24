import type { KromaClient } from '@kromatv/client';
import type { UserId } from '@kromatv/client/accounts';
import { averageBitrateBps, isFarAway, resumeSeconds } from '@kromatv/core';
import { useEffect } from 'react';
import { useEngineDecision } from '#web/features/playback/engine/use-engine-decision.hook';
import { askOpeningProgress } from '#web/features/playback/stream/opening-progress';
import { askAhead } from '#web/features/playback/stream/stream-ahead';
import { type StreamChoice, streamUrls } from '#web/features/playback/stream/stream-urls';
import { useAudioChoice } from '#web/features/playback/stream/use-audio-choice.hook';
import type { MovieView } from '#web/shared/lib/connection/api';
import { useAuth } from '#web/shared/lib/providers/auth';

// Four seconds of anything heavier is a download nobody asked for.
const MOST_BPS = 25_000_000;

async function anchorOf(client: KromaClient, viewer: UserId, item: MovieView): Promise<number> {
  const progress = await askOpeningProgress(client, { itemId: item.id, viewer });
  return resumeSeconds(progress, item.durationMs);
}

/** Asks for the beginning of `item` while its page is read, where the server is
 * so far that waiting for it after Play would be felt. */
export function useStreamAhead(item: MovieView): void {
  const { client, user } = useAuth();
  const { decision, throughShaka } = useEngineDecision(item);
  const { audioIndex } = useAudioChoice(item);
  const viewer = user?.id;
  const wanted = decision.kind !== 'direct' && (averageBitrateBps(item) ?? 0) <= MOST_BPS;

  useEffect(() => {
    if (!viewer || !wanted) {
      return undefined;
    }
    const leaving = new AbortController();
    const ask = (anchor: number) => {
      const choice: StreamChoice = { itemId: item.id, decision, throughShaka, anchor, audioIndex };
      const letGo = askAhead(streamUrls(client.media, choice));
      leaving.signal.addEventListener('abort', letGo);
    };
    void Promise.all([isFarAway(client.route.media()), anchorOf(client, viewer, item)]).then(
      ([away, anchor]) => away && !leaving.signal.aborted && ask(anchor),
      () => undefined,
    );
    return () => leaving.abort();
  }, [client, viewer, wanted, item, decision, throughShaka, audioIndex]);
}
