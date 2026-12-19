import type { DeviceId } from '@kromatv/client';
import type { CastReceiver } from '@kromatv/client/cast';
import { isGoogleCastReceiver } from '@kromatv/core';
import type { AirPlayChoice } from './airplay-row.component';
import { castPicker } from './cast-picker.component';

/** The screen a cast press plays on. When one road is the only choice, the
 *  press goes straight to the browser's own chooser: AirPlay's picker, or the
 *  Google Cast row. Otherwise the one the person picks, `null` for this device,
 *  and `undefined` when dismissed or handed to AirPlay. */
export function chooseScreen(
  receivers: CastReceiver[],
  airPlay?: AirPlayChoice | null,
): Promise<DeviceId | null | undefined> {
  if (airPlay && receivers.length === 0) {
    airPlay.show();
    return Promise.resolve(undefined);
  }
  const only = receivers.length === 1 && !airPlay ? receivers[0] : undefined;
  return only && isGoogleCastReceiver(only) ? Promise.resolve(only.id) : castPicker({ airPlay });
}
