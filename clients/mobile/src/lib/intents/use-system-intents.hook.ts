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
import { answerAsks } from './system-asks';
import { answerAsk } from './title-ask';

/** Answers what Siri, Shortcuts or a Spotlight result asked of the app: opens
 *  or plays a title, or opens the downloads to clear the watched ones. */
export function useSystemIntents(): void {
  const client = useClient();
  const router = useRouter();
  const { play } = usePlay();

  const answer = useCallback(
    (pending: AppIntentInvocation[]) =>
      answerAsks(pending, {
        forget: removePendingInvocationAsync,
        title: (ask) =>
          answerAsk(ask, {
            playback: client.playback,
            open: (target) => router.push(titleRoute(target)),
            play,
          }),
        clearWatched: () => router.push({ pathname: '/downloads', params: { clear: 'watched' } }),
      }),
    [client, router, play],
  );
  useAppIntents(answer);
}
