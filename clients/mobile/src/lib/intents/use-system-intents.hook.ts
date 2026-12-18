import {
  type AppIntentInvocation,
  removePendingInvocationAsync,
  useAppIntents,
} from 'expo-app-intents';
import { useRouter } from 'expo-router';
import { useCallback } from 'react';
import { titleRoute } from '#mobile/lib/home-sections';
import { usePlay } from '#mobile/lib/play.hook';
import { useClient } from '#mobile/lib/session';
import { answerAsk, latestAsk, titleInvocations } from './title-ask';

/** Answers what Siri, Shortcuts or a Spotlight result asked of a title: opens
 *  its page or plays it, once, then takes the asks off the queue. */
export function useSystemIntents(): void {
  const client = useClient();
  const router = useRouter();
  const { play } = usePlay();

  const answer = useCallback(
    async (pending: AppIntentInvocation[]) => {
      const ask = latestAsk(pending);
      const handled = titleInvocations(pending).map(({ id }) => removePendingInvocationAsync(id));
      await Promise.allSettled(handled);
      if (ask) {
        await answerAsk(ask, {
          playback: client.playback,
          open: (target) => router.push(titleRoute(target)),
          play,
        });
      }
    },
    [client, router, play],
  );
  useAppIntents(answer);
}
