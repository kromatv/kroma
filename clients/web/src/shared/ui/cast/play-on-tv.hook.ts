import type { DeviceId } from '@kromatv/client';
import type { ItemId } from '@kromatv/client/media';
import { useCast, useT } from '@kromatv/ui';
import { toast } from '@kromatv/ui/kit';
import { castPicker } from '#web/shared/ui/cast/cast-picker.component';
import { isTold } from './cast-failure';
import { obviousReceiver } from './obvious-receiver';

/** Plays `itemId` on a television: the only one, or the one the person picks,
 *  with a toast when it cannot be reached. Null while no television is there,
 *  so nothing offers an action that cannot do anything. */
export function usePlayOnTv(itemId: ItemId | undefined): (() => Promise<void>) | null {
  const t = useT();
  const { available, receivers, active, playOn } = useCast();
  if (!available || !itemId) {
    return null;
  }
  const choose = async (): Promise<DeviceId | null> => {
    const obvious = obviousReceiver(receivers, active);
    return obvious ? obvious.id : ((await castPicker()) ?? null);
  };
  return async () => {
    const picked = await choose();
    if (!picked) {
      return;
    }
    const failure = await playOn(picked, itemId);
    if (isTold(failure)) {
      toast({ message: t(failure) });
    }
  };
}
