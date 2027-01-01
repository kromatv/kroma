import type { ItemId } from '@kromatv/client/media';
import { useFlag } from '@kromatv/core/react';
import { type PlayerOnScreenProps, useOnScreen } from '@kromatv/ui';
import { useAppPlatform } from '#app/shared/platform/app-platform';

interface PlayerOnScreenOptions {
  /** False for a title played with no server behind it. Default true. */
  online?: boolean;
  /** People watch together: nobody is taken from the film to somebody's page. */
  inRoom: boolean;
}

/** Who is on screen and what is heard in the title `id`, as a player shows it, and the
 *  way to the page of somebody of its cast. */
export function usePlayerOnScreen(
  id: ItemId,
  { online = true, inRoom }: PlayerOnScreenOptions,
): PlayerOnScreenProps {
  const { client, openPerson } = useAppPlatform();
  const offered = useFlag('onScreen');
  return {
    data: useOnScreen(offered && online ? client : null, id),
    onPerson: inRoom ? undefined : openPerson,
  };
}
