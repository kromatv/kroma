import { useFlag } from '@kromatv/core/react';
import { type PlayerOnScreenProps, useOnScreen } from '@kromatv/ui';
import type { PlayerSlotState } from '#tv/shared/playback/player-dock';
import { useClient, useNav } from '#tv/shared/navigation/router';

/** Who is on screen and what is heard in the title playing, and the way to the page of
 *  somebody of its cast, which takes the player's place. In a room nobody is taken from
 *  the film. */
export function usePlayerOnScreen({
  item,
  room,
}: Pick<PlayerSlotState, 'item' | 'room'>): PlayerOnScreenProps {
  const client = useClient();
  const nav = useNav();
  const offered = useFlag('onScreen');
  return {
    data: useOnScreen(offered ? client : null, item.id),
    onPerson: room ? undefined : ({ name }) => nav.swap('person', { name }),
  };
}
