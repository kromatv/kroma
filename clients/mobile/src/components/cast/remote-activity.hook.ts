import type { ActivityStore } from '@kromatv/widgets/activities';
import { useCast } from '@kromatv/ui';
import { useEffect, useRef } from 'react';
import { useT } from '#mobile/lib/i18n';
import { useOnScreen } from '#mobile/lib/on-screen.hook';
import { usePosterImage } from '#mobile/lib/poster-image.hook';
import { aimRemote } from '../../../modules/tv-remote';
import { remoteMoment } from './remote-moment';
import { useRemoteTarget } from './remote-target.hook';

const SETTLED_MS = 8_000;

const ignored = () => undefined;

function forget(store: ActivityStore): void {
  void aimRemote(null).catch(ignored);
  void store.end('remote').catch(ignored);
}

/** Aims the buttons of the remote's Live Activity at the TV this phone drives. */
export function useRemoteAimed(): void {
  const { active } = useCast();
  const target = useRemoteTarget(active);
  const aimedRef = useRef<string | null>(null);
  useEffect(() => {
    const aimed = target && JSON.stringify(target);
    if (target && aimed !== aimedRef.current) {
      void aimRemote(target).catch(ignored);
    }
    aimedRef.current = aimed;
  });
}

/** Shows what the driven TV plays in a Live Activity, and takes it away a moment
 *  after nothing plays there. With the phone locked the TV is not heard, so only
 *  the app on screen says anything. */
export function useRemoteTold(store: ActivityStore): void {
  const t = useT();
  const onScreen = useOnScreen();
  const { active, position } = useCast();
  const picture = usePosterImage(active?.nowPlaying?.item);
  const plays = Boolean(active?.nowPlaying);

  useEffect(() => {
    const activity = active && onScreen ? remoteMoment(active, position(), t) : null;
    if (activity) {
      void store.show({ activity, picture }).catch(ignored);
    }
  });

  useEffect(() => {
    if (plays || !onScreen) {
      return undefined;
    }
    const timer = setTimeout(() => forget(store), SETTLED_MS);
    return () => clearTimeout(timer);
  }, [onScreen, plays, store]);
}

/** Takes the remote off the Lock Screen when the account is left. */
export function useRemoteLeft(store: ActivityStore): void {
  useEffect(() => () => forget(store), [store]);
}
