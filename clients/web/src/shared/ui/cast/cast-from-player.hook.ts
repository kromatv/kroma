import { usePlayOn } from '@kromatv/app';
import type { ItemId } from '@kromatv/client/media';
import type { RoomSession } from '@kromatv/core';
import { useCast, useT } from '@kromatv/ui';
import { toast } from '@kromatv/ui/kit';
import type { AirPlayChoice } from './airplay-row.component';
import { isTold } from './cast-failure';
import { chooseScreen } from './choose-screen';

interface PlayerAt {
  session: RoomSession | null;
  positionMs: () => number;
  onClose: () => void;
  airPlay?: AirPlayChoice | null;
}

/** The player's cast press: plays the title from where it is on the screen
 *  the person chooses, in the player's room when people watch together, says
 *  why it could not, and closes the player once the screen has it. AirPlay, when offered, is one of the choices and keeps the
 *  player open, since the picture goes on playing from it. */
export function useCastFromPlayer(itemId: ItemId, at: PlayerAt): () => Promise<void> {
  const t = useT();
  const { receivers } = useCast();
  const playOn = usePlayOn(at.session);
  return async () => {
    const picked = await chooseScreen(receivers, at.airPlay);
    if (!picked) {
      return;
    }
    const failure = await playOn(picked, { itemId, positionMs: at.positionMs() });
    if (isTold(failure)) {
      toast({ message: t(failure) });
    } else if (!failure) {
      at.onClose();
    }
  };
}
