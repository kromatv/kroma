import { AirPlayStage } from '@kromatv/app';
import { Player } from '@kromatv/ui';
import type { ReactNode } from 'react';
import type { AirPlay } from '#web/features/playback/cast/use-airplay.hook';

/** The face the player puts over its stage while an AirPlay screen has the
 *  picture, or nothing. A direct child of the player's root. */
export function airPlayElsewhere(airplay: Pick<AirPlay, 'active'>, art: string | null): ReactNode {
  if (!airplay.active) {
    return null;
  }
  return (
    <Player.Elsewhere>
      <AirPlayStage art={art} />
    </Player.Elsewhere>
  );
}
