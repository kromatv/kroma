import type { ItemId, MediaItem } from '@kromatv/client/media';
import { type Href, usePreventRemove, useRouter } from 'expo-router';
import { type RefObject, useEffect, useEffectEvent, useRef, useState } from 'react';
import { goBack } from '#mobile/lib/nav';
import { useClient } from '#mobile/lib/session';
import type { Engine } from './engine';
import { usePlayerNext } from './room/use-player-next.hook';

// The screen leaving the stack for ANY reason (pop, replace, gesture) must
// kill audio before the native dismissal even starts.
function useSilentDismissal(engine: Engine): void {
  const [guarded, setGuarded] = useState(true);
  usePreventRemove(guarded, ({ repeat }) => {
    engine.shutdown();
    setGuarded(false);
    repeat();
  });
}

interface Ending {
  item: MediaItem;
  engine: Engine;
  navigatedRef: RefObject<boolean>;
  play: (itemId: ItemId) => void;
}

// At its end the title gives way to the next episode, or to the page the player
// was opened from, unless the viewer already asked for something else.
function useEnd({ item, engine, navigatedRef, play }: Ending): void {
  const client = useClient();
  const router = useRouter();
  const follow = useEffectEvent((following: MediaItem | null) => {
    if (following) {
      play(following.id);
    } else {
      goBack(router);
    }
  });
  useEffect(() => {
    if (engine.endedNonce === 0 || navigatedRef.current) {
      return;
    }
    navigatedRef.current = true;
    void client.playback
      .nextEpisode(item.id)
      .then((following) => follow(following))
      .catch(() => goBack(router));
  }, [engine.endedNonce, navigatedRef, client, item.id, router]);
}

interface Leaving extends Pick<Ending, 'item' | 'engine'> {
  next: MediaItem | null | undefined;
}

/** Every way out of the player, each of which silences it first: back, a page
 * of the app, or another title. */
export function usePlayerExits({ item, engine, next }: Leaving) {
  const router = useRouter();
  const navigatedRef = useRef(false);
  const goOn = usePlayerNext({
    item,
    next,
    alone: (itemId: ItemId) => {
      navigatedRef.current = true;
      engine.shutdown();
      router.replace(`/player/${itemId}`);
    },
  });
  useSilentDismissal(engine);
  useEnd({ item, engine, navigatedRef, play: goOn.playItem });
  return {
    goOn,
    exit: () => {
      engine.shutdown();
      goBack(router);
    },
    leaveFor: (href: Href) => {
      navigatedRef.current = true;
      engine.shutdown();
      router.dismissTo(href);
    },
  };
}

export type PlayerExits = ReturnType<typeof usePlayerExits>;
