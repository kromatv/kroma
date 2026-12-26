import { useEffect, useEffectEvent } from 'react';
import { sessionTarget } from '#tv/shared/navigation/nav-policy';
import { useNav } from '#tv/shared/navigation/router';
import { useAuth } from '#tv/shared/providers/auth';
import { useRecommend } from '#tv/shared/providers/recommend';

function useFirstScreen(): boolean {
  const { route } = useNav();
  const { ready, user } = useAuth();
  const { isAnswered } = useRecommend();
  if (!ready || sessionTarget({ ready, user, route: route.name })) {
    return false;
  }
  return route.name !== 'home' || isAnswered;
}

/** Tells when the first screen can be shown: the session is on a screen it may stay on, and the
 *  server answered for the rows of a home. */
export function useAppReady(onReady: () => void): void {
  const isReady = useFirstScreen();
  const told = useEffectEvent(onReady);
  useEffect(() => {
    if (isReady) {
      told();
    }
  }, [isReady]);
}
