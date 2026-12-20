import type { ItemId } from '@kromatv/client/media';
import { useCast, useT } from '@kromatv/ui';
import { toast } from '@kromatv/ui/kit';
import type { AirPlayChoice } from './airplay-row.component';
import { isTold } from './cast-failure';
import { chooseScreen } from './choose-screen';

interface PlayerAt {
  positionMs: () => number;
  onClose: () => void;
  airPlay?: AirPlayChoice | null;
}

/** The player's cast press: plays the title from where it is on the screen
 *  the person chooses, says why it could not, and closes the player once the
 *  screen has it. AirPlay, when offered, is one of the choices and keeps the
 *  player open, since the picture goes on playing from it. */
export function useCastFromPlayer(itemId: ItemId, at: PlayerAt): () => Promise<void> {
  const t = useT();
  const { receivers, playOn } = useCast();
  return async () => {
    const picked = await chooseScreen(receivers, at.airPlay);
    if (!picked) {
      return;
    }
    const failure = await playOn(picked, itemId, at.positionMs());
    if (isTold(failure)) {
      toast({ message: t(failure) });
    } else if (!failure) {
      at.onClose();
    }
  };
}
