import { useEffect, useEffectEvent, useState } from 'react';
import { sessionTarget } from '#tv/shared/navigation/nav-policy';
import { useNav } from '#tv/shared/navigation/router';
import { useAuth } from '#tv/shared/providers/auth';
import { useRecommend } from '#tv/shared/providers/recommend';

const PATIENCE_MS = 2000;

function useIsPlaced(): boolean {
  const { route } = useNav();
  const { ready, user } = useAuth();
  return ready && !sessionTarget({ ready, user, route: route.name });
}

/** Whether there is a screen to draw yet. A television that kept a session draws none until it
 *  knows where it goes, and the picker only when the server is slow to say: it would be made for
 *  nothing. */
export function useHasScreen(): boolean {
  const { ready } = useAuth();
  const isPlaced = useIsPlaced();
  const [hasScreen, setHasScreen] = useState(isPlaced);
  if (isPlaced && !hasScreen) {
    setHasScreen(true);
  }
  useEffect(() => {
    if (ready) {
      return undefined;
    }
    const late = setTimeout(() => setHasScreen(true), PATIENCE_MS);
    return () => clearTimeout(late);
  }, [ready]);
  return hasScreen;
}

function useFirstScreen(): boolean {
  const { route } = useNav();
  const { isAnswered } = useRecommend();
  const isPlaced = useIsPlaced();
  return isPlaced && (route.name !== 'home' || isAnswered);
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
